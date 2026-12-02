import { Ratelimit } from "@upstash/ratelimit"
import { redis } from "@/lib/redis"
import { contarEnMemoria, llaveDeIp } from "@/lib/auth/login-limite"
import { esDeLectura, type Permiso } from "./permisos"

// Límite de uso por credencial, con la misma fábrica y el mismo criterio que
// lib/rate-limit.ts: si Redis no está configurado, degrada a «permitido» en vez
// de bloquear. Un limitador caído no debe dejar a un agente sin trabajar.
//
// La diferencia es que aquí sí se anota en la bitácora cuándo degradó, para que
// nadie confunda «no había límite» con «el límite no estaba puesto».
//
// Umbrales iniciales, sin tráfico real que los calibre: Lisboa revisa su lista
// una o dos veces al día y propone un puñado de borradores, así que 60 lecturas
// y 20 escrituras por minuto le sobran y a la vez frenan un bucle.
const LECTURAS_POR_MINUTO = 60
const ESCRITURAS_POR_MINUTO = 20

// Cupo por IP, ANTES de autenticar. Protege de tokens inventados, no del uso
// legítimo: 120 por minuto le sobra a cualquier agente real y a la vez evita
// que alguien llene la bitácora y ocupe conexiones de base probando basura.
// Valor SUGERIDO, pendiente de confirmar. Con 0 se apaga.
const IP_POR_MINUTO_SUGERIDO = 120

/** Cuántas filas `auth.rechazo` se escriben por IP y por minuto. */
const TOPE_RECHAZOS_EN_BITACORA = 5

const PERMITIDO_SIN_REDIS = { success: true, limit: 0, remaining: 0, reset: 0, degradado: true } as const

/** Entero de una variable de entorno, con aviso y respaldo si no cuadra. */
function enteroDeVariable(nombre: string, sugerido: number, minimo = 0) {
  const crudo = process.env[nombre]
  if (crudo === undefined || crudo === "") return sugerido
  const valor = Number(crudo)
  if (!Number.isInteger(valor) || valor < minimo) {
    // Sin imprimir el valor: puede venir de la configuración del despliegue.
    console.warn(`[agentes] ${nombre} no es un entero válido (mínimo ${minimo}); se usa ${sugerido}.`)
    return sugerido
  }
  return valor
}

export function cupoPorIp() {
  return enteroDeVariable("AGENTES_LIMITE_IP_POR_MINUTO", IP_POR_MINUTO_SUGERIDO)
}

function crearLimitador(prefijo: string, tokens: number) {
  if (!redis) return null
  return new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(tokens, "1 m"),
    prefix: `ratelimit:${prefijo}`,
  })
}

const lecturaLimitador = crearLimitador("agente-lectura", LECTURAS_POR_MINUTO)
const escrituraLimitador = crearLimitador("agente-escritura", ESCRITURAS_POR_MINUTO)

// El limitador por IP se crea a demanda porque su cupo sale de una variable y
// se lee en cada petición (así se puede probar sin recargar el módulo).
const porIpLimitadores = new Map<number, Ratelimit>()
function limitadorPorIp(tokens: number) {
  if (!redis) return null
  const existente = porIpLimitadores.get(tokens)
  if (existente) return existente
  const nuevo = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(tokens, "1 m"),
    prefix: "ratelimit:agente-ip",
  })
  porIpLimitadores.set(tokens, nuevo)
  return nuevo
}

export type ResultadoLimite = {
  success: boolean
  limit: number
  remaining: number
  reset: number
  /** `true` cuando no había Redis y se dejó pasar sin contar. */
  degradado: boolean
}

/**
 * Revisa el cupo de una credencial. La llave es `agente:<credencialId>`; los
 * tokens por variable de entorno (Kioto y Estocolmo en transición) no tienen
 * id, así que se agrupan por nombre de agente.
 */
export async function revisarLimite(
  identificador: { credencialId: string | null; agente: string },
  permiso: Permiso,
): Promise<ResultadoLimite> {
  const limitador = esDeLectura(permiso) ? lecturaLimitador : escrituraLimitador
  if (!limitador) return { ...PERMITIDO_SIN_REDIS }

  const llave = `agente:${identificador.credencialId ?? `env:${identificador.agente}`}`
  const r = await limitador.limit(llave)
  return { success: r.success, limit: r.limit, remaining: r.remaining, reset: r.reset, degradado: false }
}

/**
 * Cupo por IP, pensado para correr ANTES de autenticar.
 *
 * Decisión explícita: sin Redis las rutas de agente quedan ABIERTAS (no se
 * corta a un agente legítimo porque Upstash no esté), pero el respaldo en
 * memoria sigue aplicando el tope dentro de cada instancia, que es lo que
 * evita la inundación de la base y de la bitácora. Nunca lanza hacia la ruta.
 *
 * La llave es el HMAC de la IP, no la IP: viaja a Upstash y una IP es un dato
 * personal.
 */
export async function revisarLimitePorIp(ip: string): Promise<ResultadoLimite> {
  const tokens = cupoPorIp()
  if (tokens === 0) return { success: true, limit: 0, remaining: 0, reset: 0, degradado: false }

  const llave = llaveDeIp(ip)
  const limitador = limitadorPorIp(tokens)

  if (!limitador) return conMemoria(llave, tokens)

  try {
    const r = await limitador.limit(llave)
    return { success: r.success, limit: r.limit, remaining: r.remaining, reset: r.reset, degradado: false }
  } catch (error) {
    console.error("[agentes] El limitador por IP no respondió; se usa el respaldo en memoria:", error)
    return conMemoria(llave, tokens)
  }
}

/** Respaldo por instancia: best-effort, pero frena una inundación local. */
function conMemoria(llave: string, tokens: number): ResultadoLimite {
  const { excedido } = contarEnMemoria(`agente-ip:${llave}`, tokens, 60_000)
  return {
    success: !excedido,
    limit: tokens,
    remaining: 0,
    reset: Date.now() + 60_000,
    degradado: true,
  }
}

/**
 * ¿Se puede escribir otra fila de rechazo por esta IP?
 *
 * Sin esto, cualquiera con un token inventado llena `AuditoriaAgente`: cada
 * 401 escribía una fila. Se permiten las primeras 5 por minuto; en la sexta se
 * escribe UNA fila `auth.rechazo_masivo` con el conteo, y de ahí en adelante
 * nada. Los éxitos no pasan por aquí: siempre se registran.
 */
export async function puedeRegistrarRechazo(
  ip: string,
): Promise<{ registrar: boolean; masivo: boolean; intentos: number }> {
  const llave = `agente-rechazo:${llaveDeIp(ip)}`
  const intentos = await contarRechazos(llave)
  if (intentos <= TOPE_RECHAZOS_EN_BITACORA) return { registrar: true, masivo: false, intentos }
  if (intentos === TOPE_RECHAZOS_EN_BITACORA + 1) return { registrar: true, masivo: true, intentos }
  return { registrar: false, masivo: false, intentos }
}

/**
 * Contador de ventana fija de un minuto. Con Redis es compartido entre
 * instancias, que es lo que hace falta: en memoria, cada instancia serverless
 * tendría su propio tope de 5 y el total se multiplicaría por cuántas haya.
 */
async function contarRechazos(llave: string) {
  if (!redis) return contarEnMemoria(llave, TOPE_RECHAZOS_EN_BITACORA, 60_000).intentos
  try {
    const ventana = Math.floor(Date.now() / 60_000)
    const conVentana = `${llave}:${ventana}`
    const n = await redis.incr(conVentana)
    if (n === 1) await redis.expire(conVentana, 120)
    return n
  } catch (error) {
    console.error("[agentes] No se pudo contar los rechazos en Redis:", error)
    return contarEnMemoria(llave, TOPE_RECHAZOS_EN_BITACORA, 60_000).intentos
  }
}

export const TOPE_RECHAZOS = TOPE_RECHAZOS_EN_BITACORA

/** Segundos que debe esperar quien se pasó del cupo, para `Retry-After`. */
export function segundosDeEspera(resultado: ResultadoLimite) {
  return Math.max(1, Math.ceil((resultado.reset - Date.now()) / 1000))
}
