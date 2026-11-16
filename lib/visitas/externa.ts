import type { VisitaExterna } from "@prisma/client"
import type { VisitaExternaInput } from "@/lib/diagnostico/schemas"

/** Dominio comparable: sin protocolo, sin www, sin ruta, en minúsculas. */
export function hostDe(value: string | null | undefined): string | null {
  if (!value) return null
  const limpio = value.trim().toLowerCase()
  if (!limpio) return null
  try {
    const host = new URL(limpio.includes("://") ? limpio : `https://${limpio}`).hostname
    return host.replace(/^www\./, "") || null
  } catch {
    return null
  }
}

/** Forma con la que la visita entra al pipeline (FormularioCampos.visita). */
export function visitaComoInput(v: VisitaExterna): VisitaExternaInput {
  return {
    codigo: v.codigo,
    codigo_corto: v.codigo_corto,
    campana: v.campana,
    fecha: v.fecha.toISOString(),
    negocio: v.negocio,
    stand: v.stand,
    vende: v.vende,
    ciudad: v.ciudad,
    giro: v.giro,
    url: v.url,
    red: v.red,
    competidor: v.competidor,
    veredicto: v.veredicto as VisitaExternaInput["veredicto"],
    veredicto_titulo: v.veredicto_titulo,
    enc: v.enc,
    web: v.web,
    red_pct: v.red_pct,
    mensaje: v.mensaje,
    criterios: (v.criterios ?? {}) as Record<string, number>,
    evidencia: v.evidencia,
    hallazgos: v.hallazgos,
    sintomas: v.sintomas,
  }
}
