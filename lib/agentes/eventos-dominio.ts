import type { Prisma } from "@prisma/client"

/**
 * La bandeja de salida de hechos de negocio.
 *
 * El problema que resuelve: hasta ahora, cuando terminaba un diagnóstico o se
 * publicaba una validación, el hito quedaba en un `console.error` si algo
 * fallaba después. Nadie lo recogía, y el seguimiento del cliente no empezaba
 * nunca. Lo que hace falta es que el aviso viva o muera junto con el hecho:
 *
 * - si el hecho se revierte, el aviso no queda (van en la MISMA transacción);
 * - si el hecho se guarda, el aviso tampoco se pierde;
 * - y quien lo convierte en trabajo corre después, sin poder tumbar el hecho.
 *
 * Por eso `registrarEventoDominio` recibe el `tx` de quien lo llama y no abre
 * su propia transacción: si abriera una, dejaría de ser una bandeja de salida
 * y volvería a ser un aviso que se puede perder.
 */

export const TIPOS_EVENTO_DOMINIO = [
  "diagnostico.completado",
  "validacion.publicada",
  // Pendientes hasta que haya quién los produzca: "modulo.contratado" espera
  // que algo marque un PlanModulo como contratado (hoy nada lo hace).
] as const

export type TipoEventoDominio = (typeof TIPOS_EVENTO_DOMINIO)[number]

/**
 * Deja constancia del hito, una sola vez.
 *
 * La `clave` es la idempotencia: `<tipo>:<id del hecho>`. Dos intentos de
 * registrar lo mismo dejan una fila, y el segundo no es un error — es lo
 * normal cuando un diagnóstico se vuelve a procesar.
 *
 * Devuelve `true` si esta llamada fue la que lo registró.
 */
export async function registrarEventoDominio(
  tx: Prisma.TransactionClient,
  evento: { tipo: TipoEventoDominio; clave: string; payload: Record<string, string> },
): Promise<boolean> {
  const yaEsta = await tx.eventoDominio.findUnique({
    where: { clave: evento.clave },
    select: { id: true },
  })
  if (yaEsta) return false

  await tx.eventoDominio.create({
    data: { tipo: evento.tipo, clave: evento.clave, payload: evento.payload },
  })
  return true
}

/** `diagnostico.completado:<leadId>` y sus hermanas, en un solo lugar. */
export function claveDeEvento(tipo: TipoEventoDominio, id: string) {
  return `${tipo}:${id}`
}
