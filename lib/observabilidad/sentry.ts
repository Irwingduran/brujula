/**
 * Opciones comunes de Sentry para los tres entornos de ejecución (servidor,
 * edge y navegador). Cada `Sentry.init` las extiende con lo propio.
 *
 * - El DSN es público (viaja en el bundle del navegador); vive en
 *   NEXT_PUBLIC_SENTRY_DSN. Sin DSN el SDK queda apagado y no estorba.
 * - `environment` separa producción de las vistas previas de Vercel y del
 *   local, para que un error de una rama no se confunda con uno real.
 * - Trazas: todas en local (para verlas al probar), 10 % en producción.
 *   Ajustar en Sentry → Settings → Stats si la cuota se queda corta.
 */
const entorno =
  process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "development"

export const sentryOpciones = {
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled: Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN),
  environment: entorno,
  tracesSampleRate: entorno === "production" ? 0.1 : 1.0,
  // Los logs del SDK sólo en local; en producción son ruido.
  debug: false,
} as const
