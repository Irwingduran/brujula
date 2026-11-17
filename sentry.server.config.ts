// Sentry en el servidor (runtime nodejs). Lo carga instrumentation.ts.
import * as Sentry from "@sentry/nextjs"
import { sentryOpciones } from "@/lib/observabilidad/sentry"

Sentry.init({
  ...sentryOpciones,
  integrations: [
    // Los console.warn / console.error que ya hay en rutas API y lib llegan
    // a Sentry como logs y quedan junto al error que los acompaña, en lugar
    // de perderse en los logs efímeros de Vercel. `log` e `info` se quedan
    // fuera para no gastar cuota en ruido.
    Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] }),
  ],
})
