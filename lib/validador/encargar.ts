import { prisma } from "@/lib/prisma"
import type { Prisma } from "@prisma/client"
import { validacionAutomatica } from "@/lib/ajustes"
import { enviarAValidador, validadorConfigurado } from "@/lib/validador/enviar"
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

export interface EncargoEnviado extends Encargo {
  enviado?: boolean
  motivo?: string
}

/** Crea la Validacion y, si hay webhook, la manda y deja el estado acorde. */
export async function encargarYEnviar(leadId: string): Promise<EncargoEnviado> {
  const encargo = await encargarValidacion(leadId)
  if (!encargo.ok || !encargo.payload || !encargo.id) return encargo
  if (!validadorConfigurado()) {
    return { ...encargo, enviado: false, motivo: "VALIDADOR_WEBHOOK_URL o VALIDADOR_WEBHOOK_KEY sin configurar" }
  }
  const envio = await enviarAValidador(encargo.payload)
  await prisma.validacion.update({
    where: { id: encargo.id },
    data: envio.ok
      ? { estado: "enviada", enviado_at: new Date(), intentos: { increment: 1 } }
      : { estado: "fallida", intentos: { increment: 1 }, errores: [envio.error ?? "error desconocido"] },
  })
  return { ...encargo, enviado: envio.ok, motivo: envio.ok ? undefined : envio.error }
}

/**
 * Disparo automático: encarga sólo si el interruptor está prendido, el lead
 * tiene diagnóstico interno Y una visita del agente ya recibida (la mirada por
 * reglas sola no amerita a Estocolmo), y no existe ya una validación viva. El
 * script manual se salta estas guardas a propósito: es la válvula para forzar.
 */
export async function encargarSiProcede(leadId: string): Promise<{ encargado: boolean; motivo: string }> {
  if (!(await validacionAutomatica())) return { encargado: false, motivo: "validación automática apagada" }

  const lead = await prisma.lead.findUnique({
    where: { id: leadId },
    select: {
      sintomas_json: true,
      visitas_agente: { where: { recibido_at: { not: null } }, take: 1, select: { id: true } },
      validaciones: { where: { estado: { not: "fallida" } }, take: 1, select: { id: true } },
    },
  })
  if (!lead) return { encargado: false, motivo: "lead desconocido" }
  if (!Array.isArray(lead.sintomas_json) || !lead.sintomas_json.length) {
    return { encargado: false, motivo: "sin diagnóstico interno todavía" }
  }
  if (!lead.visitas_agente.length) return { encargado: false, motivo: "sin visita del agente recibida" }
  if (lead.validaciones.length) return { encargado: false, motivo: "ya hay una validación viva" }

  const r = await encargarYEnviar(leadId)
  if (!r.ok) return { encargado: false, motivo: r.error ?? "no se pudo encargar" }
  return { encargado: true, motivo: r.enviado ? `enviada (${r.id})` : `creada sin enviar: ${r.motivo} (${r.id})` }
}
