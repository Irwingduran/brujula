import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto"
import type { Agente } from "./permisos"

// Tokens de agente. El token en claro existe un solo instante: se imprime al
// emitirlo y de la base solo se puede recuperar su hash, así que un volcado de
// la base no sirve para entrar. Mismo criterio que una contraseña, salvo que
// aquí el hash es rápido a propósito: se verifica en cada petición y el token
// tiene 256 bits de azar, no la entropía de una contraseña humana.

const BYTES_DE_AZAR = 32
const LARGO_DEL_PREFIJO = 8

/**
 * Token nuevo, con marca legible para reconocerlo si aparece en un log ajeno:
 * `brj_<agente>_<32 bytes en base64url>`.
 */
export function generarToken(agente: Agente) {
  return `brj_${agente}_${randomBytes(BYTES_DE_AZAR).toString("base64url")}`
}

/**
 * Huella que se guarda. Con `AGENTES_TOKEN_PEPPER` definida se usa HMAC, para
 * que el hash solo sirva en esta instalación; sin ella, SHA-256 a secas.
 *
 * Cambiar o quitar la pimienta invalida TODOS los tokens emitidos: hay que
 * volver a emitirlos. Por eso no se toca sin plan.
 */
export function hashToken(token: string) {
  const pimienta = process.env.AGENTES_TOKEN_PEPPER
  return pimienta
    ? createHmac("sha256", pimienta).update(token).digest("hex")
    : createHash("sha256").update(token).digest("hex")
}

/**
 * Trozo del token que sí se puede guardar en claro, para reconocer cuál es
 * cuál en el admin y al revocar. Son los primeros caracteres de la parte
 * aleatoria, no del token completo: la marca `brj_<agente>_` es igual en todos
 * los tokens de un mismo agente y no distinguiría ninguno.
 *
 * 8 caracteres de base64url son 48 bits: suficiente para no confundirse entre
 * un puñado de credenciales, y demasiado poco para adivinar el resto.
 */
export function prefijoDeToken(token: string) {
  const azar = token.replace(/^brj_[a-z]+_/, "")
  return azar.slice(0, LARGO_DEL_PREFIJO)
}

/**
 * Comparación sin fuga de tiempo. La búsqueda en la base ya va por hash (que
 * es una igualdad exacta en Postgres), pero el camino de la variable de
 * entorno de Kioto y Estocolmo sí compara secretos en memoria.
 */
export function igualesEnTiempoConstante(a: string, b: string) {
  const ba = Buffer.from(a)
  const bb = Buffer.from(b)
  return ba.length === bb.length && timingSafeEqual(ba, bb)
}

/** El token del header `Authorization: Bearer`, o "" si no viene. */
export function tokenDelHeader(request: Request) {
  const header = request.headers.get("authorization") ?? ""
  return header.startsWith("Bearer ") ? header.slice(7).trim() : ""
}
