import { createHash, timingSafeEqual } from "node:crypto"

/**
 * Autenticación de los crons de Vercel, que mandan `Authorization: Bearer
 * <CRON_SECRET>`.
 *
 * Antes se comparaba con `!==`, que corta en cuanto encuentra una diferencia:
 * el tiempo de respuesta filtra cuántos caracteres acertó quien prueba. Aquí
 * se comparan los SHA-256 de los dos valores, así que la comparación siempre
 * recorre 32 bytes y además no filtra el largo del secreto.
 *
 * Sin CRON_SECRET configurado se rechaza todo: un cron abierto es una puerta
 * para que cualquiera dispare purgas.
 */
export function cronAutorizado(request: Request): boolean {
  const esperado = process.env.CRON_SECRET
  if (!esperado) return false

  const header = request.headers.get("authorization") ?? ""
  const recibido = header.startsWith("Bearer ") ? header.slice(7).trim() : ""
  if (!recibido) return false

  const a = createHash("sha256").update(recibido).digest()
  const b = createHash("sha256").update(esperado).digest()
  return timingSafeEqual(a, b)
}
