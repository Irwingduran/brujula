import { prisma } from "@/lib/prisma"
import type { Prisma } from "@prisma/client"
import type { WebsiteAnalysis } from "@/lib/ai/contracts"
import type { EvidenciaCriterio } from "@/lib/visitas/agente-resultado"
import type { Criterios } from "@/lib/visitas/puntaje"
import {
  VERSION_CATALOGO,
  productorPresenciaExterior,
  productorVisitaAgente,
  sintomasInternos,
  type PayloadValidador,
  type ProductorExterno,
} from "@/lib/validador/contrato"

/**
 * Arma el encargo de conciliación de un lead y lo guarda como Validacion.
 *
 * Sólo se encarga cuando el negocio tiene **los dos lados**: diagnóstico
 * interno con síntomas y al menos un productor externo con componentes. Si
 * falta uno, no hay nada que conciliar y se dice cuál falta.
 */
export interface Encargo {
  ok: boolean
  id?: string
  payload?: PayloadValidador
  error?: string
}

export async function construirPayload(leadId: string): Promise<{ payload?: PayloadValidador; error?: string }> {
  const lead = await prisma.lead.findUnique({
    where: { id: leadId },
    select: {
      id: true,
      created_at: true,
      sintomas_json: true,
      url_sitio: true,
      website_analisis: true,
      visita: { select: { id: true, fecha: true } },
      visitas_agente: {
        where: { recibido_at: { not: null } },
        orderBy: { recibido_at: "desc" },
        take: 1,
        select: { criterios: true, evidencia: true, mensaje: true, recibido_at: true },
      },
    },
  })
  if (!lead) return { error: "Lead desconocido" }

  const sintomas = sintomasInternos(lead.sintomas_json)
  if (!sintomas.length) return { error: "El lead no tiene diagnóstico interno con síntomas" }

  const productores: ProductorExterno[] = []
  const agente = lead.visitas_agente[0]
  if (agente?.criterios) {
    productores.push(
      productorVisitaAgente(
        agente.criterios as Criterios,
        agente.mensaje,
        (agente.evidencia as Record<string, EvidenciaCriterio> | null) ?? null,
        agente.recibido_at,
      ),
    )
  }
  const presencia = productorPresenciaExterior(
    null,
    (lead.website_analisis as WebsiteAnalysis | null) ?? null,
    lead.url_sitio || null,
    lead.created_at,
  )
  if (presencia) productores.push(presencia)

  if (!productores.length) return { error: "El negocio no tiene nada observado desde fuera" }

  return {
    payload: {
      id: "",
      negocioId: lead.id,
      versionCatalogo: VERSION_CATALOGO,
      enviadoAt: new Date().toISOString(),
      interno: {
        diagnosticoId: lead.id,
        fecha: lead.created_at.toISOString(),
        teniaVisitaVinculada: Boolean(lead.visita),
        sintomas,
      },
      externo: { productores },
    },
  }
}

/** Crea la Validacion y deja el payload guardado, con su propio id dentro. */
export async function encargarValidacion(leadId: string): Promise<Encargo> {
  const { payload, error } = await construirPayload(leadId)
  if (!payload) return { ok: false, error }

  const validacion = await prisma.validacion.create({
    data: {
      lead_id: leadId,
      version_catalogo: payload.versionCatalogo,
      enviado: { ...payload } as unknown as Prisma.InputJsonValue,
    },
    select: { id: true },
  })
  const conId = { ...payload, id: validacion.id }
  await prisma.validacion.update({
    where: { id: validacion.id },
    data: { enviado: conId as unknown as Prisma.InputJsonValue },
  })
  return { ok: true, id: validacion.id, payload: conId }
}
