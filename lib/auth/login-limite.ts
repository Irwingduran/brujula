import { createHash } from "node:crypto"

// Decisión de qué hacer con un intento de login, aislada como función pura
// para poder probarla sin servidor, sin Redis y sin base.
//
// Por qué el login de admin NO degrada a «permitido» como el resto de los
// limitadores (lib/rate-limit.ts lo hace a propósito para no dejar a nadie sin
// diagnóstico): aquí el volumen es de unos pocos intentos al día y el activo
// es el más sensible que hay. Un limitador apagado sin que nadie lo note es
// peor que un login que falla ruidosamente.
//
// La salida de emergencia existe porque el dueño no debe quedar fuera de su
// propio panel por una caída de Upstash: se prende a mano, con aviso en los
// logs, y está documentada en .env.example.

export type Veredicto = "permitir" | "negar" | "error_config"

export type EstadoLimitador =
  /** El limitador respondió y deja pasar. */
  | { tipo: "permitido" }
  /** El limitador respondió y se pasó del cupo. */
  | { tipo: "excedido" }
  /** No hay Redis configurado, así que no hubo límite. */
  | { tipo: "sin_configurar" }
  /** Hay Redis, pero la llamada falló (timeout, red). */
  | { tipo: "fallo" }

export function decidirLogin(entrada: {
  produccion: boolean
  estado: EstadoLimitador
  /** ADMIN_LOGIN_SIN_REDIS === "permitir" */
  emergencia: boolean
}): Veredicto {
  const { produccion, estado, emergencia } = entrada

  if (estado.tipo === "excedido") return "negar"

  // Sin Redis en producción: cerrado, salvo que la emergencia esté prendida.
  if (estado.tipo === "sin_configurar") {
    if (!produccion) return "permitir"
    return emergencia ? "permitir" : "error_config"
  }

  // Redis configurado pero caído: se deja pasar. Que Upstash se caiga no debe
  // dejar al dueño fuera; quien cuenta en ese hueco es el respaldo en memoria.
  if (estado.tipo === "fallo") return "permitir"

  return "permitir"
}

/** `true` cuando corremos en el despliegue de producción. */
export function esProduccion() {
  return process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production"
}

export function emergenciaPrendida() {
  return process.env.ADMIN_LOGIN_SIN_REDIS === "permitir"
}

/**
 * Llave del limitador por correo. Va hasheada: las llaves viajan a Upstash y
 * quedan en su almacén, y un correo es un dato personal. El hash alcanza para
 * contar intentos del mismo correo sin guardar cuál.
 */
export function llaveDeEmail(email: string) {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex")
}

// ── Respaldo en memoria, por instancia ─────────────────────────────────────
// Solo cubre el hueco de «Redis configurado pero caído». No persiste entre
// invocaciones serverless, así que es best-effort a propósito: frena un bucle
// dentro de una misma instancia y no pretende ser el límite de verdad.

type Ventana = { hasta: number; intentos: number }
const enMemoria = new Map<string, Ventana>()

export function contarEnMemoria(llave: string, tope: number, ventanaMs: number) {
  const ahora = Date.now()
  const actual = enMemoria.get(llave)
  if (!actual || actual.hasta <= ahora) {
    enMemoria.set(llave, { hasta: ahora + ventanaMs, intentos: 1 })
    return { excedido: false, intentos: 1 }
  }
  actual.intentos++
  return { excedido: actual.intentos > tope, intentos: actual.intentos }
}

export function olvidarEnMemoria(llave: string) {
  enMemoria.delete(llave)
}

/** Solo para pruebas: deja el contador en memoria como recién arrancado. */
export function reiniciarMemoria() {
  enMemoria.clear()
}
