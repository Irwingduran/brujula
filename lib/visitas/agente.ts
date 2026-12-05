import type { Prisma } from "@prisma/client"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import type { WizardData } from "@/lib/types"
import { hostDe } from "@/lib/visitas/externa"
import { normalizar, normalizarCiudad } from "@/lib/visitas/vincular"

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
const LIMITE_MINUTOS = Number(process.env.AGENTE_LIMITE_MINUTOS) || 10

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

    // El dueño que llega desde el enlace de su propia visita va a escribir el
    // mismo negocio y la misma ciudad que ya revisamos. Sin esto se le
    // encargaría a Kioto una visita nueva para redescubrir lo mismo.
    const yaRevisado = await visitaDelMismoNegocio(entrada)
    if (yaRevisado) {
      console.info(`[visita-agente] no se encarga: ${entrada.negocio} (${entrada.ciudad}) ya tiene la visita ${yaRevisado}`)
      return
    }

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

// ── Encargo desde el admin ───────────────────────────────────────────────────

const texto = (max: number) => z.string().trim().max(max)
const vacioANull = (v: string) => (v ? v : null)

/** Lo que el dueño escribe en /admin/visitas para encargar una visita sin wizard. */
export const EntradaManualSchema = z.object({
  negocio: texto(200).min(1, "Falta el nombre del negocio."),
  ciudad: texto(120).min(1, "Falta la ciudad."),
  vende: texto(200).transform(vacioANull),
  giro: texto(80).transform(vacioANull),
  url: texto(2000).transform(vacioANull).refine((v) => !v || /^https?:\/\//i.test(v), "La URL debe empezar con http:// o https://"),
  red: texto(2000).transform(vacioANull),
  leadId: texto(60).transform(vacioANull),
  forzar: z.boolean().default(false),
})
export type EntradaManual = z.infer<typeof EntradaManualSchema>

export type ResultadoEncargoManual =
  | { ok: true; id: string; webhookOk: boolean }
  | { ok: false; error: "sin_agente" }
  | { ok: false; error: "duplicada"; existenteId: string }

/**
 * Id de una visita viva o ya revisada del mismo negocio, si la hay. Encargar
 * dos veces el mismo negocio cuesta diez minutos de agente y capturas nuevas
 * para redescubrir lo mismo, así que se evita en los dos caminos: el encargo a
 * mano del admin y el disparo del wizard.
 *
 * Se reconoce igual que en `vincular.ts` —mismo normalizador, y el dominio
 * manda sobre el nombre— porque es la misma pregunta: «¿es este el negocio que
 * ya visitamos?». Cuando cada camino la contestaba a su modo, un acento de
 * diferencia («Cemitas La Atomica» a mano, «Cemitas La Atómica» como lo
 * devolvió Maps) bastaba para encargar la visita dos veces.
 *
 * El nombre se compara contra los dos que puede traer la visita previa: el que
 * se escribió al encargarla y el que encontró el agente, que es el que acaba
 * en la `VisitaExterna` y el que precarga el paso 1 del dueño.
 *
 * Se incluyen las ya decididas (`aprobada`) porque justo ése es el caso del
 * dueño que llega desde el enlace de su propia visita: ya existe y no hay nada
 * que volver a mirar. Las `rechazada` y `fallida` no cuentan: ahí sí conviene
 * volver a intentarlo.
 */
async function visitaDelMismoNegocio(entrada: EntradaVisitaAgente): Promise<string | null> {
  const candidatas = await prisma.visitaAgente.findMany({
    where: { estado: { in: ["pendiente", "en_curso", "lista", "aprobada"] } },
    select: { id: true, entrada: true, negocio_encontrado: true },
    orderBy: { created_at: "desc" },
    take: 200,
  })
  const host = hostDe(entrada.url)
  const nombre = normalizar(entrada.negocio)
  const ciudad = normalizarCiudad(entrada.ciudad)

  const repetida = candidatas.find((v) => {
    const e = v.entrada as unknown as EntradaVisitaAgente
    // Mismo sitio, mismo negocio: no hace falta que coincida el nombre ni la
    // ciudad (el dueño puede escribir una y Maps devolver el municipio).
    if (host && hostDe(e.url) === host) return true
    // El nombre solo no basta: hay homónimos entre ciudades.
    if (!nombre || normalizarCiudad(e.ciudad) !== ciudad) return false
    const encontrado = (v.negocio_encontrado as { nombre?: string } | null)?.nombre
    return nombre === normalizar(e.negocio) || nombre === normalizar(encontrado)
  })
  return repetida?.id ?? null
}

/**
 * Visita encargada a mano desde el admin: misma entrada que arma el wizard,
 * pero sin sesión (`sesion_id` nulo es lo que la distingue) y, si se indica,
 * ya colgada de un lead para que al aprobarse se le pegue sola. Si ya hay una
 * visita del mismo negocio —mismo dominio, o mismo nombre y ciudad—, no se
 * duplica salvo que se fuerce.
 */
export async function encargarVisitaManual(datos: EntradaManual): Promise<ResultadoEncargoManual> {
  if (!agenteConfigurado()) return { ok: false, error: "sin_agente" }

  const entrada: EntradaVisitaAgente = {
    negocio: datos.negocio,
    ciudad: datos.ciudad,
    vende: datos.vende,
    giro: datos.giro,
    url: datos.url,
    red: datos.red,
  }

  if (!datos.forzar) {
    const repetida = await visitaDelMismoNegocio(entrada)
    if (repetida) return { ok: false, error: "duplicada", existenteId: repetida }
  }

  const visita = await prisma.visitaAgente.create({
    data: {
      lead_id: datos.leadId,
      entrada: entrada as unknown as Prisma.InputJsonObject,
      limite_minutos: LIMITE_MINUTOS,
    },
  })
  const webhookOk = await enviarWebhook(visita.id, entrada, visita.limite_minutos)
  return { ok: true, id: visita.id, webhookOk }
}

/** POST al webhook del agente; actualiza estado e intentos según la respuesta. */
export async function enviarWebhook(visitaId: string, entrada: EntradaVisitaAgente, limiteMinutos: number): Promise<boolean> {
  const url = process.env.AGENTE_WEBHOOK_URL
  const key = process.env.AGENTE_WEBHOOK_KEY
  if (!url) return false

  const headers: Record<string, string> = { "Content-Type": "application/json" }
  if (key) headers.Authorization = `Bearer ${key}`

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

/**
 * Al promover la sesión a Lead, la visita hereda el lead_id. Si ya se había
 * aprobado (materializada como VisitaExterna) y el lead aún no tiene visita,
 * se vincula también, para que el diagnóstico que arranca enseguida la lea.
 */
export async function vincularVisitasAgenteALead(tx: Prisma.TransactionClient, sessionId: string, leadId: string) {
  await tx.visitaAgente.updateMany({ where: { sesion_id: sessionId, lead_id: null }, data: { lead_id: leadId } })
  const aprobada = await tx.visitaAgente.findFirst({
    where: { sesion_id: sessionId, estado: "aprobada", visita_externa_id: { not: null } },
    orderBy: { recibido_at: "desc" },
    select: { visita_externa_id: true },
  })
  if (!aprobada?.visita_externa_id) return
  const yaTiene = await tx.visitaExterna.findUnique({ where: { lead_id: leadId }, select: { id: true } })
  if (yaTiene) return
  await tx.visitaExterna.updateMany({
    where: { id: aprobada.visita_externa_id, lead_id: null },
    data: { lead_id: leadId, vinculo: "agente", vinculado_at: new Date() },
  })
}
