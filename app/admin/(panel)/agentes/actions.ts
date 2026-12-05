"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { exigirSuperadmin } from "@/lib/auth/require-admin"
import {
  LISBOA_ACTIVA,
  PUBLICACION_AUTOMATICA,
  VALIDACION_AUTOMATICA,
  fijarAjuste,
  lisboaActiva,
  publicacionAutomatica,
  validacionAutomatica,
} from "@/lib/ajustes"

const RUTA = "/admin/agentes"

// Estos dos interruptores cambian cómo opera la máquina para todos los
// clientes (si Estocolmo recibe el encargo solo, y si su resultado se publica
// sin que nadie lo revise), así que son del dueño. Antes bastaba con tener
// sesión: getServerSession() sin authOptions ni siquiera traía el rol.

/** Encargo automático a Estocolmo al llegar la visita. Vive aquí, en el Resumen de agentes. */
export async function alternarEncargoAction() {
  await exigirSuperadmin()
  const prendida = await validacionAutomatica()
  await fijarAjuste(VALIDACION_AUTOMATICA, prendida ? "0" : "1")
  revalidatePath(RUTA)
  redirect(RUTA)
}

/** Publicación del resultado de Estocolmo: automática o con aprobación del admin. */
export async function alternarPublicacionAction() {
  await exigirSuperadmin()
  const prendida = await publicacionAutomatica()
  await fijarAjuste(PUBLICACION_AUTOMATICA, prendida ? "0" : "1")
  revalidatePath(RUTA)
  redirect(RUTA)
}

/**
 * El interruptor de Lisboa. Nace apagada, al revés que los otros dos: su API
 * escribe borradores dirigidos a clientes reales, así que prenderla es una
 * decisión del dueño y no un efecto de haber desplegado.
 */
export async function alternarLisboaAction() {
  await exigirSuperadmin()
  const prendida = await lisboaActiva()
  await fijarAjuste(LISBOA_ACTIVA, prendida ? "0" : "1")
  revalidatePath(RUTA)
  redirect(RUTA)
}
