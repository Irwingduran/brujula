import { Ratelimit } from "@upstash/ratelimit"
import { redis } from "@/lib/redis"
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

const PERMITIDO_SIN_REDIS = { success: true, limit: 0, remaining: 0, reset: 0, degradado: true } as const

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

/** Segundos que debe esperar quien se pasó del cupo, para `Retry-After`. */
export function segundosDeEspera(resultado: ResultadoLimite) {
  return Math.max(1, Math.ceil((resultado.reset - Date.now()) / 1000))
}
