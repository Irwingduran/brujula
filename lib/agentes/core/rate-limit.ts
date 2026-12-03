import { Ratelimit } from "@upstash/ratelimit"
import { redis } from "@/lib/redis"
import { contarEnMemoria, espiarEnMemoria, llaveDeIp } from "@/lib/auth/login-limite"
import { esDeLectura, type Permiso } from "./permisos"

// Límite de uso por credencial, con la misma fábrica y el mismo criterio que
// lib/rate-limit.ts: si Redis no está configurado, degrada a «permitido» en vez
// de bloquear. Un limitador caído no debe dejar a un agente sin trabajar.
//
// La diferencia es que aquí sí se anota en la bitácora cuándo degradó, para que
// nadie confunda «no había límite» con «el límite no estaba puesto».
//
// Cupos por agente y por tipo, por minuto. Valores SUGERIDOS, sin tráfico real
// que los calibre, configurables con AGENTES_CUPO_<AGENTE>_<LECTURAS|ESCRITURAS>.
//
// Kioto escribe mucho más que los otros a propósito: sube las capturas de una
// visita de una en una, hasta 40 por visita (MAX_CAPTURAS en
// app/api/agente/visitas/[id]/capturas/route.ts), y todas cuentan como
// escritura. Con 20/min una visita legítima se habría llevado un 429 a media
// subida. Lisboa revisa su lista una o dos veces al día y propone un puñado de
// borradores, así que 60/20 le sobran y a la vez frenan un bucle.
const CUPOS_SUGERIDOS = {
  lisboa: { lecturas: 60, escrituras: 20 },
  kioto: { lecturas: 60, escrituras: 120 },
  estocolmo: { lecturas: 60, escrituras: 60 },
} as const

/** Cupo de un agente para un tipo de operación, con la variable si está. */
export function cupoDeAgente(agente: string, tipo: "lecturas" | "escrituras") {
  const sugerido =
    CUPOS_SUGERIDOS[agente as keyof typeof CUPOS_SUGERIDOS]?.[tipo] ??
    CUPOS_SUGERIDOS.lisboa[tipo]
  return enteroDeVariable(`AGENTES_CUPO_${agente.toUpperCase()}_${tipo.toUpperCase()}`, sugerido, 1)
}

/**
 * Qué hacer al excederse el cupo de un agente.
 *
 * Arranca en «observar» a propósito: nadie sabe todavía cómo reaccionan las
 * rutinas de Kioto y Estocolmo ante un 429, y un cupo mal calibrado podría
 * perder las capturas de una visita. Así el dueño ve el uso real unos días,
 * con las filas `limite.excedido_observado` de la bitácora, y después decide.
 *
 * Se lee en cada petición, no al cargar el módulo, para poder probarlo. En
 * Vercel, cambiar la variable igual requiere redesplegar.
 */
export function modoDelLimite(): "observar" | "bloquear" {
  return process.env.AGENTES_LIMITE_MODO === "bloquear" ? "bloquear" : "observar"
}

// Cupo por IP, ANTES de autenticar. Protege de tokens inventados, no del uso
// legítimo, y para que eso sea cierto solo cuentan los RECHAZOS: un agente con
// credencial válida puede pedir todo el día sin gastar nada de este cupo. Si
// contara todas las peticiones, un agente legítimo detrás de una IP compartida
// —o simplemente trabajando rápido— se chocaría con un 429 que no le toca.
//
// 120 rechazos por minuto desde una misma IP ya es alguien probando basura.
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

/**
 * Un limitador por (prefijo, cupo), creado a demanda y reutilizado.
 *
 * A demanda y no al cargar el módulo porque los cupos salen de variables que
 * se leen en cada petición: así se pueden probar y cambiar sin recargar nada.
 */
const limitadores = new Map<string, Ratelimit>()
function crearLimitador(prefijo: string, tokens: number) {
  if (!redis) return null
  const llaveCache = `${prefijo}:${tokens}`
  const existente = limitadores.get(llaveCache)
  if (existente) return existente
  const nuevo = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(tokens, "1 m"),
    prefix: `ratelimit:${prefijo}`,
  })
  limitadores.set(llaveCache, nuevo)
  return nuevo
}

function limitadorDeAgente(agente: string, tipo: "lecturas" | "escrituras") {
  const prefijo = `agente-${tipo === "lecturas" ? "lectura" : "escritura"}-${agente}`
  return crearLimitador(prefijo, cupoDeAgente(agente, tipo))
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
  const tipo = esDeLectura(permiso) ? "lecturas" : "escrituras"
  const limitador = limitadorDeAgente(identificador.agente, tipo)
  if (!limitador) return { ...PERMITIDO_SIN_REDIS }

  const llave = `agente:${identificador.credencialId ?? `env:${identificador.agente}`}`
  try {
    const r = await limitador.limit(llave)
    return { success: r.success, limit: r.limit, remaining: r.remaining, reset: r.reset, degradado: false }
  } catch (error) {
    console.error("[agentes] El limitador por agente no respondió; se deja pasar:", error)
    return { ...PERMITIDO_SIN_REDIS }
  }
}

/**
 * ¿Se puede anotar otra fila de «cupo excedido» para este agente?
 *
 * En modo observar la petición pasa, pero la bitácora se escribe: sin tope,
 * un agente con un bucle llenaría la tabla con el mismo aviso. Una por agente
 * y por minuto alcanza para ver el patrón.
 */
export async function puedeAnotarExcesoObservado(agente: string): Promise<boolean> {
  const llave = `agente-exceso:${agente}`
  if (!redis) return contarEnMemoria(llave, 1, 60_000).intentos === 1
  try {
    const ventana = Math.floor(Date.now() / 60_000)
    const conVentana = `${llave}:${ventana}`
    const n = await redis.incr(conVentana)
    if (n === 1) await redis.expire(conVentana, 120)
    return n === 1
  } catch {
    return contarEnMemoria(llave, 1, 60_000).intentos === 1
  }
}

/**
 * Cupo por IP, para correr ANTES de autenticar. SOLO LEE: no consume.
 *
 * Que solo lea es la mitad del diseño. La otra mitad es `registrarRechazoPorIp`,
 * que es la única que consume y que se llama únicamente cuando la
 * autenticación falló. Así un token válido nunca gasta cupo por IP, y el cupo
 * cuenta exactamente lo que queríamos frenar: intentos con basura.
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
  const limitador = crearLimitador("agente-ip", tokens)

  if (!limitador) return espiandoMemoria(llave, tokens)

  try {
    const r = await limitador.getRemaining(llave)
    const agotado = r.remaining <= 0
    if (agotado) console.warn("[agentes] cupo por IP agotado")
    return { success: !agotado, limit: tokens, remaining: r.remaining, reset: r.reset, degradado: false }
  } catch (error) {
    console.error("[agentes] El limitador por IP no respondió; se usa el respaldo en memoria:", error)
    return espiandoMemoria(llave, tokens)
  }
}

/**
 * Consume una unidad del cupo por IP. Se llama SOLO cuando la autenticación
 * falló: es lo que hace que el cupo frene a quien prueba tokens y no al agente
 * que trabaja.
 *
 * No lanza ni devuelve nada útil: lo que decide si se corta es la lectura de
 * la siguiente petición.
 */
export async function registrarRechazoPorIp(ip: string) {
  const tokens = cupoPorIp()
  if (tokens === 0) return

  const llave = llaveDeIp(ip)
  const limitador = crearLimitador("agente-ip", tokens)
  if (!limitador) {
    contarEnMemoria(`agente-ip:${llave}`, tokens, 60_000)
    return
  }
  try {
    await limitador.limit(llave)
  } catch (error) {
    console.error("[agentes] No se pudo contar el rechazo por IP:", error)
    contarEnMemoria(`agente-ip:${llave}`, tokens, 60_000)
  }
}

/** Respaldo por instancia, también de solo lectura. */
function espiandoMemoria(llave: string, tokens: number): ResultadoLimite {
  const { excedido, intentos } = espiarEnMemoria(`agente-ip:${llave}`, tokens)
  if (excedido) console.warn("[agentes] cupo por IP agotado")
  return {
    success: !excedido,
    limit: tokens,
    remaining: Math.max(0, tokens - intentos),
    reset: Date.now() + 60_000,
    degradado: true,
  }
}

/**
 * ¿Se puede escribir otra fila de rechazo por esta IP?
 *
 * Sin esto, cualquiera con un token inventado llena `AuditoriaAgente`: cada
 * 401 escribía una fila. Se permiten las primeras 5 por minuto; en la sexta se
 * escribe UNA fila `auth.rechazo_masivo`, y de ahí en adelante nada. Los
 * éxitos no pasan por aquí: siempre se registran.
 *
 * OJO al leer esa fila: `intentos_en_ventana` es el conteo AL MOMENTO DE
 * ESCRIBIRLA (siempre 6, el que disparó el tope), no el total de la ventana.
 * Los intentos que siguen se cuentan en Redis pero no actualizan la fila. Para
 * saber el total real hay que mirar el contador, no la bitácora.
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
