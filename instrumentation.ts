// Punto de entrada de instrumentación de Next.js: registra Sentry en el
// servidor y en edge, y captura los errores de Server Components, server
// actions y middleware que no pasan por ningún try/catch.
import * as Sentry from "@sentry/nextjs"

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config")
    // Deja en los logs del arranque si el panel está entrando o no. El cierre
    // del login sin Upstash es deliberado; esto solo lo hace visible sin tener
    // que intentar entrar para descubrirlo.
    const { diagnosticoEntornoLogin } = await import("./lib/auth/entorno-login.mjs")
    diagnosticoEntornoLogin()
  }
  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config")
  }
}

export const onRequestError = Sentry.captureRequestError
