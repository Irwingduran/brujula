import { timingSafeEqual } from "crypto"

/**
 * El validador se identifica con VALIDADOR_TOKEN en `Authorization: Bearer`.
 * Es un token propio, distinto del de la rutina de visitas
 * (AGENTE_VISITAS_TOKEN): así se puede rotar uno sin tirar al otro, y un token
 * filtrado no abre las dos puertas.
 *
 * Sin token configurado se rechaza todo: /api/validador/* no existe para nadie
 * hasta que se habilite a propósito.
 */
export function autorizarValidador(request: Request): boolean {
  const esperado = process.env.VALIDADOR_TOKEN
  if (!esperado) return false
  const header = request.headers.get("authorization") ?? ""
  const recibido = header.startsWith("Bearer ") ? header.slice(7).trim() : ""
  if (!recibido) return false
  const a = Buffer.from(recibido)
  const b = Buffer.from(esperado)
  return a.length === b.length && timingSafeEqual(a, b)
}
