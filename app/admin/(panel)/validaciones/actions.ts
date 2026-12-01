"use server"

import { getServerSession } from "next-auth"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { prisma } from "@/lib/prisma"
import { publicarValidacion, rechazarValidacion } from "@/lib/validador/publicar"
import { reintentarValidacion } from "@/lib/validador/reintentar"

const RUTA = "/admin/validaciones"

async function exigirSesion() {
  const session = await getServerSession()
  if (!session) redirect("/admin/login")
}

function volver(id: string, params: Record<string, string>) {
  revalidatePath(RUTA)
  revalidatePath(`${RUTA}/${id}`)
  redirect(`${RUTA}/${id}?${new URLSearchParams(params).toString()}`)
}

export async function publicarValidacionAction(formData: FormData) {
  await exigirSesion()
  const id = String(formData.get("id") ?? "")
  const comentario = String(formData.get("comentario") ?? "")
  if (!id) redirect(RUTA)
  const r = await publicarValidacion(id, comentario)
  volver(id, r.ok ? { ok: "Publicada: ya es lo que ve el negocio." } : { error: r.error })
}

export async function rechazarValidacionAction(formData: FormData) {
  await exigirSesion()
  const id = String(formData.get("id") ?? "")
  const comentario = String(formData.get("comentario") ?? "")
  if (!id) redirect(RUTA)
  const r = await rechazarValidacion(id, comentario)
  volver(id, r.ok ? { ok: "Rechazada; no se publica." } : { error: r.error })
}

/**
 * Reenvío manual desde el tablero. A diferencia del reintento automático,
 * aquí no aplica el tope de intentos: el admin que aprieta el botón es la
 * autoridad. Sólo se niega si ya hay resultado.
 */
export async function reenviarValidacionAction(formData: FormData) {
  await exigirSesion()
  const id = String(formData.get("id") ?? "")
  if (!id) redirect(RUTA)
  const v = await prisma.validacion.findUnique({
    where: { id },
    select: { id: true, intentos: true, estado: true, enviado: true, recibido_at: true },
  })
  if (!v) volver(id, { error: "Validación desconocida." })
  if (v!.recibido_at) volver(id, { error: "Ya tiene resultado; no se reenvía." })
  const r = await reintentarValidacion(v!)
  volver(id, {
    [r === "enviada" ? "ok" : "error"]:
      r === "enviada"
        ? "Reenviada; Valente ya la tiene."
        : r === "fallida"
          ? "El reenvío falló otra vez; revisa el webhook y el detalle de errores."
          : "No se reenvió: otro proceso la tomó o falta el webhook configurado.",
  })
}
