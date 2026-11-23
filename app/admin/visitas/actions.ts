"use server"

import { getServerSession } from "next-auth"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { aprobarVisitaAgente, rechazarVisitaAgente } from "@/lib/visitas/aprobar"
import { prisma } from "@/lib/prisma"
import { enviarWebhook, encargarVisitaManual, EntradaManualSchema, type EntradaVisitaAgente } from "@/lib/visitas/agente"
import { compartirVisita } from "@/lib/visitas/compartir"
import type { EstadoCompartir } from "@/components/admin/compartir-visita"
import { regenerarDiagnostico } from "@/lib/diagnostico/regenerar"
import { PUBLICACION_AUTOMATICA, VALIDACION_AUTOMATICA, fijarAjuste, publicacionAutomatica, validacionAutomatica } from "@/lib/ajustes"

const RUTA = "/admin/visitas"

// El middleware cubre /admin/*, pero la sesión se
// verifica aquí también para no depender de eso.
async function exigirSesion() {
  const session = await getServerSession()
  if (!session) redirect("/admin/login")
}

function volver(id: string, params: Record<string, string>) {
  revalidatePath(RUTA)
  revalidatePath(`${RUTA}/${id}`)
  redirect(`${RUTA}/${id}?${new URLSearchParams(params).toString()}`)
}

/**
 * Interruptor del encargo automático a Valente cuando llega una visita.
 * Vive en la base (tabla Ajuste) para aplicar al instante, sin redeploy:
 * es la válvula para recuperar el control manual sin perder el flujo.
 */
export async function alternarValidacionAutomaticaAction() {
  await exigirSesion()
  const prendida = await validacionAutomatica()
  await fijarAjuste(VALIDACION_AUTOMATICA, prendida ? "0" : "1")
  revalidatePath(RUTA)
  redirect(RUTA)
}

/**
 * Interruptor de PUBLICACIÓN del resultado de Valente: en automático se
 * vuelve el diagnóstico visible al llegar; en manual espera el botón de
 * aprobar del admin. Sólo el admin lo toca.
 */
export async function alternarPublicacionAutomaticaAction() {
  await exigirSesion()
  const prendida = await publicacionAutomatica()
  await fijarAjuste(PUBLICACION_AUTOMATICA, prendida ? "0" : "1")
  revalidatePath(RUTA)
  redirect(RUTA)
}

export async function aprobarVisitaAction(formData: FormData) {
  await exigirSesion()
  const id = String(formData.get("id") ?? "")
  const comentario = String(formData.get("comentario") ?? "")
  if (!id) redirect(RUTA)
  const r = await aprobarVisitaAgente(id, comentario)
  if (!r.ok) volver(id, { error: r.error })
  const lead = await prisma.visitaExterna.findUnique({ where: { id: (r as { visitaExternaId: string }).visitaExternaId }, select: { lead_id: true } })
  if (lead?.lead_id) revalidatePath(`/admin/leads/${lead.lead_id}`)
  volver(id, {
    ok: (r as { vinculada: boolean }).vinculada
      ? "Visita aprobada y vinculada al lead. Si ya tenía diagnóstico, regenéralo desde Expo PyME para que la retome."
      : "Visita aprobada. No se vinculó al lead: aún no existe o ya tiene una visita a mano.",
  })
}

/**
 * Publica el diagnóstico de la visita (si no lo estaba) y devuelve un enlace
 * para compartirlo. Es una acción aparte de aprobar a propósito: aprobar
 * materializa la visita hacia dentro, compartir la expone hacia fuera.
 *
 * Devuelve el enlace en vez de redirigir con él: el token sólo se conoce al
 * acuñarlo, y metido en un query param acabaría en el historial del navegador
 * y en los logs del servidor.
 */
export async function compartirVisitaAction(
  _estado: EstadoCompartir,
  formData: FormData,
): Promise<EstadoCompartir> {
  await exigirSesion()
  const id = String(formData.get("id") ?? "")
  if (!id) return { error: "Falta la visita." }
  const v = await prisma.visitaAgente.findUnique({ where: { id }, select: { visita_externa_id: true } })
  if (!v?.visita_externa_id) {
    return { error: "Primero apruébala: el enlace se arma sobre la visita ya materializada." }
  }
  const { url, publicada } = await compartirVisita(v.visita_externa_id)
  revalidatePath(`${RUTA}/${id}`)
  return { url, publicada }
}

export async function rechazarVisitaAction(formData: FormData) {
  await exigirSesion()
  const id = String(formData.get("id") ?? "")
  const comentario = String(formData.get("comentario") ?? "")
  if (!id) redirect(RUTA)
  const r = await rechazarVisitaAgente(id, comentario)
  if (!r.ok) volver(id, { error: r.error })
  volver(id, { ok: "Visita rechazada. El comentario queda guardado para corregir al agente." })
}

/** Reenvía el webhook de una visita pendiente o fallida (p. ej. tras arreglar al agente). */
export async function reenviarVisitaAction(formData: FormData) {
  await exigirSesion()
  const id = String(formData.get("id") ?? "")
  if (!id) redirect(RUTA)
  const v = await prisma.visitaAgente.findUnique({ where: { id }, select: { estado: true, entrada: true, limite_minutos: true, recibido_at: true } })
  if (!v) volver(id, { error: "Visita no encontrada." })
  if (v!.recibido_at) volver(id, { error: "Esta visita ya tiene resultado; no se reenvía." })
  await prisma.visitaAgente.update({ where: { id }, data: { estado: "pendiente", intentos: 0, errores: [] } })
  const ok = await enviarWebhook(id, v!.entrada as unknown as EntradaVisitaAgente, v!.limite_minutos)
  volver(id, ok ? { ok: "Webhook reenviado; el agente ya la tiene." } : { error: "El webhook falló otra vez; revisa AGENTE_WEBHOOK_URL y la clave." })
}

// ── Visitas a mano ───────────────────────────────────────────────────────────

function volverLista(params: Record<string, string>) {
  revalidatePath(RUTA)
  redirect(`${RUTA}?${new URLSearchParams(params).toString()}`)
}

/** Encarga una visita al agente con los datos escritos en el admin, sin wizard. */
export async function encargarVisitaManualAction(formData: FormData) {
  await exigirSesion()
  const campo = (k: string) => String(formData.get(k) ?? "")
  const parsed = EntradaManualSchema.safeParse({
    negocio: campo("negocio"),
    ciudad: campo("ciudad"),
    vende: campo("vende"),
    giro: campo("giro") === "otra" ? campo("giro_otra") : campo("giro"),
    url: campo("url"),
    red: campo("red"),
    leadId: campo("leadId"),
    forzar: formData.get("forzar") === "on",
  })
  if (!parsed.success) volverLista({ error: parsed.error.issues[0]?.message ?? "Revisa los datos del negocio." })

  const r = await encargarVisitaManual(parsed.data!)
  if (!r.ok && r.error === "sin_agente") volverLista({ error: "El agente no está configurado (AGENTE_WEBHOOK_URL)." })
  if (!r.ok && r.error === "duplicada") {
    volverLista({ error: `Ya hay una visita viva de ese negocio en esa ciudad (${r.existenteId}). Ábrela, o marca «encargar de todos modos».` })
  }
  const ok = r as { ok: true; id: string; webhookOk: boolean }
  if (parsed.data!.leadId) revalidatePath(`/admin/leads/${parsed.data!.leadId}`)
  volver(ok.id, ok.webhookOk
    ? { ok: "Visita encargada; el agente ya la tiene." }
    : { error: "La visita quedó creada pero el webhook falló; revisa AGENTE_WEBHOOK_URL y la clave, y reenvíala desde aquí." })
}

export async function regenerarDiagnosticoAction(formData: FormData) {
  await exigirSesion()
  const leadId = String(formData.get("leadId") ?? "")
  if (!leadId) volverLista({ error: "Lead no encontrado." })
  const resultado = await regenerarDiagnostico(leadId)
  if (!resultado.ok) volverLista({ error: resultado.error })
  revalidatePath(`/admin/leads/${leadId}`)
  volverLista({ ok: `Diagnóstico regenerado con la visita en ${Math.round((resultado as { ms: number }).ms / 1000)} s. El correo no se reenvía solo.` })
}

// redirect() funciona lanzando una excepción; dentro de un try/catch hay que dejarla pasar.
function isRedirect(error: unknown): boolean {
  return typeof error === "object" && error !== null && "digest" in error && String((error as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")
}
