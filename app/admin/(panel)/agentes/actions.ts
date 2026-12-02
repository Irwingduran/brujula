"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { exigirSuperadmin } from "@/lib/auth/require-admin"
import { PUBLICACION_AUTOMATICA, VALIDACION_AUTOMATICA, fijarAjuste, publicacionAutomatica, validacionAutomatica } from "@/lib/ajustes"

const RUTA = "/admin/agentes"

// Estos dos interruptores cambian cómo opera la máquina para todos los
// clientes (si Valente recibe el encargo solo, y si su resultado se publica
// sin que nadie lo revise), así que son del dueño. Antes bastaba con tener
// sesión: getServerSession() sin authOptions ni siquiera traía el rol.

/** Encargo automático a Valente al llegar la visita. Vive aquí, en el Resumen de agentes. */
export async function alternarEncargoAction() {
  await exigirSuperadmin()
  const prendida = await validacionAutomatica()
  await fijarAjuste(VALIDACION_AUTOMATICA, prendida ? "0" : "1")
  revalidatePath(RUTA)
  redirect(RUTA)
}

/** Publicación del resultado de Valente: automática o con aprobación del admin. */
export async function alternarPublicacionAction() {
  await exigirSuperadmin()
  const prendida = await publicacionAutomatica()
  await fijarAjuste(PUBLICACION_AUTOMATICA, prendida ? "0" : "1")
  revalidatePath(RUTA)
  redirect(RUTA)
}
