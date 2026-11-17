// Sentry en el navegador. Next.js carga este archivo antes que cualquier
// componente cliente, así que los errores de React (pantallas en blanco como
// la del pipeline del 16 nov 2026) y los fetch fallidos quedan registrados.
import * as Sentry from "@sentry/nextjs"
import { sentryOpciones } from "@/lib/observabilidad/sentry"

Sentry.init({
  ...sentryOpciones,
  // Sin Session Replay a propósito: el wizard captura datos del negocio y el
  // dueño; no hace falta grabar sesiones para encontrar errores.
})

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart
