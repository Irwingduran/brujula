// Punto de entrada de instrumentación de Next.js: registra Sentry en el
// servidor y en edge, y captura los errores de Server Components, server
// actions y middleware que no pasan por ningún try/catch.
import * as Sentry from "@sentry/nextjs"

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config")
  }
  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config")
  }
}

export const onRequestError = Sentry.captureRequestError
