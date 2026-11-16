import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import type { WizardData } from "@/lib/types"

/**
 * Encargo de la visita por fuera al agente remoto (docs/AGENTE_VISITA_EXTERNA.md).
 *
 * Al salir del paso 1 del wizard ya hay nombre del negocio y ciudad: se crea
 * una VisitaAgente y se le avisa al agente por webhook con el JSON que él ya
 * conoce. El agente devuelve después por POST /api/agente/visitas/{id}/resultado.
 *
 * Sin AGENTE_WEBHOOK_URL el módulo no hace nada: no crea filas ni manda
 * nada, y el wizard sigue exactamente igual. Si el webhook falla, la visita
 * queda `pendiente` con el intento contado y el cron la reintenta.
 */

const WEBHOOK_TIMEOUT_MS = 8_000
const MAX_INTENTOS = 3
export const LIMITE_MINUTOS = Number(process.env.AGENTE_LIMITE_MINUTOS) || 10

export interface EntradaVisitaAgente {
  negocio: string
  ciudad: string
  vende: string | null
  giro: string | null
  url: string | null
  red: string | null
}

export function agenteConfigurado(): boolean {
  return Boolean(process.env.AGENTE_WEBHOOK_URL)
}

/** Lo mínimo para encargar la visita es nombre y ciudad; sin eso, null. */
export function armarEntradaVisita(data: WizardData | null | undefined): EntradaVisitaAgente | null {
  const s1 = data?.step1
  if (!s1) return null
  const negocio = s1.nombre_negocio?.trim()
  const ciudad = s1.ciudad?.trim()
  if (!negocio || !ciudad) return null
  const giro = s1.industria === "otra" ? s1.industria_otra?.trim() : s1.industria
  return {
    negocio,
    ciudad,
    vende: s1.que_vende?.trim() || null,
    giro: giro || null,
    url: s1.url_sitio?.trim() || null,
    red: null,
  }
}

/**
 * Crea la visita para la sesión (una por sesión: si ya existe, no se repite
 * aunque el usuario regrese al paso 1 y cambie datos) y manda el webhook.
 * Nunca lanza: el PATCH del wizard no debe fallar por el agente.
 */
export async function encargarVisitaDesdeSesion(sessionId: string, data: WizardData | null | undefined, qa: boolean) {
  if (!agenteConfigurado() || qa) return
  try {
    const entrada = armarEntradaVisita(data)
    if (!entrada) return

    const existente = await prisma.visitaAgente.findFirst({ where: { sesion_id: sessionId }, select: { id: true } })
    if (existente) return

    const visita = await prisma.visitaAgente.create({
      data: {
        sesion_id: sessionId,
        entrada: entrada as unknown as Prisma.InputJsonObject,
        limite_minutos: LIMITE_MINUTOS,
      },
    })
    await enviarWebhook(visita.id, entrada, visita.limite_minutos)
  } catch (error) {
    console.error("[visita-agente] error encargando visita:", error)
  }
}

/** POST al webhook del agente; actualiza estado e intentos según la respuesta. */
export async function enviarWebhook(visitaId: string, entrada: EntradaVisitaAgente, limiteMinutos: number): Promise<boolean> {
  const url = process.env.AGENTE_WEBHOOK_URL
  const key = process.env.AGENTE_WEBHOOK_KEY
  if (!url) return false

  const headers: Record<string, string> = { "Content-Type": "application/json" }
  if (key) {
    headers.Authorization = `Bearer ${key}`
    headers["X-Webhook-Key"] = key
  }

  let ok = false
  let detalle = ""
  try {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ id: visitaId, ...entrada, limite_minutos: limiteMinutos }),
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
    })
    ok = res.ok
    if (!ok) detalle = `HTTP ${res.status}`
  } catch (error) {
    detalle = error instanceof Error ? error.message : String(error)
  }

  const actual = await prisma.visitaAgente.update({
    where: { id: visitaId },
    data: ok
      ? { estado: "en_curso", enviado_at: new Date(), intentos: { increment: 1 } }
      : { intentos: { increment: 1 } },
    select: { intentos: true },
  })

  if (!ok) {
    console.error(`[visita-agente] webhook falló para ${visitaId} (intento ${actual.intentos}): ${detalle}`)
    if (actual.intentos >= MAX_INTENTOS) {
      await prisma.visitaAgente.update({
        where: { id: visitaId },
        data: { estado: "fallida", errores: { push: `webhook: ${detalle}` } },
      })
    }
  }
  return ok
}

/**
 * Reintentos (cron): visitas `pendiente` cuyo webhook falló, y `en_curso`
 * que pasaron su límite sin resultado. A los MAX_INTENTOS, `fallida`.
 */
export async function reintentarVisitasAgente(): Promise<{ reenviadas: number; fallidas: number }> {
  if (!agenteConfigurado()) return { reenviadas: 0, fallidas: 0 }
  const ahora = Date.now()
  const candidatas = await prisma.visitaAgente.findMany({
    where: { estado: { in: ["pendiente", "en_curso"] }, intentos: { lt: MAX_INTENTOS } },
    select: { id: true, estado: true, entrada: true, limite_minutos: true, enviado_at: true, created_at: true },
    orderBy: { created_at: "asc" },
    take: 20,
  })

  let reenviadas = 0
  let fallidas = 0
  for (const v of candidatas) {
    const vencida = v.estado === "en_curso" && v.enviado_at && ahora - v.enviado_at.getTime() > v.limite_minutos * 60_000
    if (v.estado === "en_curso" && !vencida) continue
    const ok = await enviarWebhook(v.id, v.entrada as unknown as EntradaVisitaAgente, v.limite_minutos)
    if (ok) reenviadas++
    else fallidas++
  }

  // Las que ya agotaron intentos y siguen en curso vencidas: cerrar.
  const cerradas = await prisma.visitaAgente.updateMany({
    where: {
      estado: "en_curso",
      intentos: { gte: MAX_INTENTOS },
      enviado_at: { lt: new Date(ahora - LIMITE_MINUTOS * 60_000) },
    },
    data: { estado: "fallida", errores: { push: "sin resultado tras el límite" } },
  })
  return { reenviadas, fallidas: fallidas + cerradas.count }
}

/** Al promover la sesión a Lead, la visita hereda el lead_id. */
export async function vincularVisitasAgenteALead(tx: Prisma.TransactionClient, sessionId: string, leadId: string) {
  await tx.visitaAgente.updateMany({ where: { sesion_id: sessionId, lead_id: null }, data: { lead_id: leadId } })
}
