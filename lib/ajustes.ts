import { prisma } from "@/lib/prisma"
import { TRATOS, type Trato } from "@/lib/agentes/estados"

/**
 * Ajustes de operación guardados en la base (tabla Ajuste): se cambian desde
 * el admin y aplican al instante, sin redeploy. Sin fila guardada gana el
 * valor por defecto del código, así que una tabla vacía no apaga nada.
 */
export async function leerAjuste(clave: string, defecto: string): Promise<string> {
  const fila = await prisma.ajuste.findUnique({ where: { clave }, select: { valor: true } })
  return fila?.valor ?? defecto
}

export async function fijarAjuste(clave: string, valor: string): Promise<void> {
  await prisma.ajuste.upsert({
    where: { clave },
    update: { valor },
    create: { clave, valor },
  })
}

/**
 * Encargo automático de la conciliación a Valente cuando llega la visita del
 * agente. Nace prendido: se apaga desde /admin/visitas si hace falta recuperar
 * el control manual (el script de siempre sigue funcionando en los dos modos).
 */
export const VALIDACION_AUTOMATICA = "validacion_automatica"

export async function validacionAutomatica(): Promise<boolean> {
  return (await leerAjuste(VALIDACION_AUTOMATICA, "1")) === "1"
}

/**
 * Publicación del resultado de Valente: en automático (el default) se vuelve
 * el diagnóstico visible en cuanto llega; en manual queda `recibida` hasta que
 * el admin lo apruebe con el botón. Sólo el admin toca este interruptor.
 */
export const PUBLICACION_AUTOMATICA = "publicacion_automatica"

export async function publicacionAutomatica(): Promise<boolean> {
  return (await leerAjuste(PUBLICACION_AUTOMATICA, "1")) === "1"
}

// ── Lisboa · seguimiento de clientes ────────────────────────────────────────

/**
 * Interruptor de Lisboa. Nace APAGADA, al revés que los otros dos: su API
 * escribe borradores dirigidos a clientes reales, así que no debe poder
 * trabajar por el solo hecho de estar desplegada. Con el interruptor apagado,
 * /api/agentes/v1 responde 503 lisboa_apagada y el modo manual sigue igual.
 */
export const LISBOA_ACTIVA = "lisboa_activa"

export async function lisboaActiva(): Promise<boolean> {
  return (await leerAjuste(LISBOA_ACTIVA, "0")) === "1"
}

/**
 * Quién firma los mensajes. Vacío a propósito: inventar un nombre y ponerlo en
 * un mensaje que va a un cliente es peor que dejar el marcador visible, así
 * que mientras el dueño no lo defina, Lisboa ve "[POR DEFINIR]" y lo reporta
 * como dato faltante.
 */
export const FIRMANTE_MENSAJES = "firmante_mensajes"

export async function firmante(): Promise<string> {
  const valor = (await leerAjuste(FIRMANTE_MENSAJES, "")).trim()
  return valor || "[POR DEFINIR]"
}

/** Cómo se le habla a quien no tiene un trato propio en su contacto. */
export const TRATO_POR_DEFECTO = "trato_por_defecto"

export async function tratoPorDefecto(): Promise<Trato> {
  const valor = await leerAjuste(TRATO_POR_DEFECTO, "tu")
  return (TRATOS as readonly string[]).includes(valor) ? (valor as Trato) : "tu"
}

/**
 * Cuántos mensajes sin respuesta se toleran antes de parar. Es el freno que
 * evita que alguien reciba un recordatorio tras otro sin haber contestado
 * nunca. Acotado de 1 a 10: un valor mal escrito no debe poder apagarlo ni
 * volverlo absurdo.
 */
export const TOPE_SIN_RESPUESTA = "tope_mensajes_sin_respuesta"

export async function topeSinRespuesta(): Promise<number> {
  const valor = Number(await leerAjuste(TOPE_SIN_RESPUESTA, "3"))
  if (!Number.isInteger(valor) || valor < 1 || valor > 10) return 3
  return valor
}
