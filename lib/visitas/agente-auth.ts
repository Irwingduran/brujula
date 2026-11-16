import { timingSafeEqual } from "crypto"

/**
 * El agente se identifica con AGENTE_VISITAS_TOKEN en `Authorization: Bearer`.
 * Sin token configurado se rechaza todo: las rutas /api/agente/* no existen
 * para nadie hasta que se habiliten a propósito.
 */
export function autorizarAgente(request: Request): boolean {
  const esperado = process.env.AGENTE_VISITAS_TOKEN
  if (!esperado) return false
  const header = request.headers.get("authorization") ?? ""
  const recibido = header.startsWith("Bearer ") ? header.slice(7).trim() : ""
  if (!recibido) return false
  const a = Buffer.from(recibido)
  const b = Buffer.from(esperado)
  return a.length === b.length && timingSafeEqual(a, b)
}
