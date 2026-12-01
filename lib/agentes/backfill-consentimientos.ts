import { prisma } from "@/lib/prisma"
import { canalesDeLaCasilla } from "./consentimiento"

// Lleva a la tabla Consentimiento los permisos que ya existían como
// `Lead.consentimiento_seguimiento_at`.
//
// Va aparte de la migración SQL a propósito: así hay un solo lugar donde vive
// la regla de qué canal concede la casilla (lib/agentes/consentimiento.ts), se
// puede ensayar sin escribir, y se puede volver a correr cuando el dueño
// cambie esa interpretación. La columna original NO se toca ni se borra.
//
// Es idempotente: un lead que ya tiene su fila por canal se salta.

export type ResultadoBackfill = {
  leadsConCasilla: number
  creados: { email: number; whatsapp: number }
  yaEstaban: number
  /** Cuántas filas quedaron sin contacto, esperando `asegurarContactoDeLead`. */
  sinContacto: number
}

export async function backfillConsentimientos({ aplicar = false } = {}): Promise<ResultadoBackfill> {
  const leads = await prisma.lead.findMany({
    where: { consentimiento_seguimiento_at: { not: null } },
    select: {
      id: true,
      telefono: true,
      consentimiento_seguimiento_at: true,
      aviso_version: true,
      contacto_comercial: { select: { id: true } },
    },
  })

  const resultado: ResultadoBackfill = {
    leadsConCasilla: leads.length,
    creados: { email: 0, whatsapp: 0 },
    yaEstaban: 0,
    sinContacto: 0,
  }

  for (const lead of leads) {
    const contactoId = lead.contacto_comercial?.id ?? null
    for (const canal of canalesDeLaCasilla(lead)) {
      const yaEsta = await prisma.consentimiento.findFirst({
        where: {
          canal,
          finalidad: "seguimiento_plan",
          OR: [{ lead_id: lead.id }, ...(contactoId ? [{ contacto_id: contactoId }] : [])],
        },
      })
      if (yaEsta) {
        resultado.yaEstaban++
        continue
      }
      if (aplicar) {
        await prisma.consentimiento.create({
          data: {
            contacto_id: contactoId,
            lead_id: lead.id,
            canal,
            finalidad: "seguimiento_plan",
            otorgado_at: lead.consentimiento_seguimiento_at!,
            version_aviso: lead.aviso_version,
            fuente: "migracion",
            evidencia: "Migrado de Lead.consentimiento_seguimiento_at",
          },
        })
      }
      resultado.creados[canal]++
      if (!contactoId) resultado.sinContacto++
    }
  }

  return resultado
}
