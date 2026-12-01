"use server"

import { getServerSession } from "next-auth"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { PUBLICACION_AUTOMATICA, VALIDACION_AUTOMATICA, fijarAjuste, publicacionAutomatica, validacionAutomatica } from "@/lib/ajustes"

const RUTA = "/admin/agentes"

async function exigirSesion() {
  const session = await getServerSession()
  if (!session) redirect("/admin/login")
}

/** Encargo automático a Valente al llegar la visita. Vive aquí, en el Resumen de agentes. */
export async function alternarEncargoAction() {
  await exigirSesion()
  const prendida = await validacionAutomatica()
  await fijarAjuste(VALIDACION_AUTOMATICA, prendida ? "0" : "1")
  revalidatePath(RUTA)
  redirect(RUTA)
}

/** Publicación del resultado de Valente: automática o con aprobación del admin. */
export async function alternarPublicacionAction() {
  await exigirSesion()
  const prendida = await publicacionAutomatica()
  await fijarAjuste(PUBLICACION_AUTOMATICA, prendida ? "0" : "1")
  revalidatePath(RUTA)
  redirect(RUTA)
}
