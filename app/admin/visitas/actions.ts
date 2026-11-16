"use server"

import { getServerSession } from "next-auth"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { aprobarVisitaAgente, rechazarVisitaAgente } from "@/lib/visitas/aprobar"
import { prisma } from "@/lib/prisma"
import { enviarWebhook, type EntradaVisitaAgente } from "@/lib/visitas/agente"

const RUTA = "/admin/visitas"

// Igual que en /admin/expo: el middleware cubre /admin/*, pero la sesión se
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
