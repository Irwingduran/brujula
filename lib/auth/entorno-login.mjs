/**
 * Lo que hace falta para que el panel se pueda usar, evaluado solo a partir de
 * variables de entorno. No crea el cliente de Redis ni toca la red: se puede
 * llamar al arrancar y desde un script de build.
 *
 * Existe porque desde el PR A, si faltan las variables de Upstash en
 * producción, nadie entra al panel y lo único que se ve es un mensaje en el
 * login. El cierre es deliberado; lo que faltaba era enterarse.
 */

/**
 * Nunca devuelve valores: solo nombres de variables.
 * @param {Record<string, string | undefined>} env
 * @returns {{ errores: string[], avisos: string[] }}
 */
export function evaluarEntorno(env) {
  /** @type {string[]} */
  const errores = []
  /** @type {string[]} */
  const avisos = []

  const enVercel = Boolean(env.VERCEL)
  const esProduccion = env.VERCEL_ENV === "production"
  const hayUpstash = Boolean(env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN)
  const emergencia = env.ADMIN_LOGIN_SIN_REDIS === "permitir"

  if (!enVercel) return { errores, avisos }

  if (emergencia) {
    avisos.push(
      "ADMIN_LOGIN_SIN_REDIS=permitir: el freno de fuerza bruta del login está apagado. " +
        "Quítala cuando Upstash vuelva.",
    )
  }

  if (!hayUpstash && !emergencia) {
    const falta = /** @type {string[]} */ ([
      !env.UPSTASH_REDIS_REST_URL && "UPSTASH_REDIS_REST_URL",
      !env.UPSTASH_REDIS_REST_TOKEN && "UPSTASH_REDIS_REST_TOKEN",
    ].filter(Boolean))
    const mensaje =
      `Falta ${falta.join(" y ")}: sin almacén de límites, el login del panel queda ` +
      "cerrado y nadie podrá entrar. Configúralas en Vercel, o pon " +
      "ADMIN_LOGIN_SIN_REDIS=permitir como salida de emergencia."
    if (esProduccion) errores.push(mensaje)
    else avisos.push(mensaje)
  }

  if (!env.NEXTAUTH_SECRET) {
    const mensaje = "Falta NEXTAUTH_SECRET: sin él no hay sesiones de admin."
    if (esProduccion) errores.push(mensaje)
    else avisos.push(mensaje)
  }

  if (!env.CRON_SECRET) {
    avisos.push("Falta CRON_SECRET: los crons responderán 500 y no se ejecutará la purga.")
  }

  return { errores, avisos }
}

/**
 * Aviso al arrancar el servidor, para que el estado se vea en los logs y no
 * solo cuando alguien intente entrar. No lanza: un diagnóstico no debe
 * impedir que la app arranque.
 * @param {Record<string, string | undefined>} [env]
 */
export function diagnosticoEntornoLogin(env = process.env) {
  const esProduccion = env.VERCEL_ENV === "production" || env.NODE_ENV === "production"
  if (!esProduccion) return

  const hayUpstash = Boolean(env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN)
  const emergencia = env.ADMIN_LOGIN_SIN_REDIS === "permitir"

  if (!hayUpstash && !emergencia) {
    console.error(
      "[entorno] El login del panel está CERRADO: falta Upstash " +
        "(UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN). Nadie podrá entrar al admin.",
    )
  } else if (emergencia) {
    console.warn(
      "[entorno] ADMIN_LOGIN_SIN_REDIS=permitir: el freno de intentos del login está apagado.",
    )
  }
}

/**
 * Para el chequeo de salud: solo booleanos, nunca valores.
 * @param {Record<string, string | undefined>} [env]
 */
export function estadoEntorno(env = process.env) {
  return {
    upstash: Boolean(env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN),
    loginSinRedisPermitido: env.ADMIN_LOGIN_SIN_REDIS === "permitir",
    nextauthSecret: Boolean(env.NEXTAUTH_SECRET),
    cronSecret: Boolean(env.CRON_SECRET),
  }
}
