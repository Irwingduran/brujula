// Sentry en el runtime edge (middleware.ts). Lo carga instrumentation.ts.
import * as Sentry from "@sentry/nextjs"
import { sentryOpciones } from "@/lib/observabilidad/sentry"

Sentry.init({ ...sentryOpciones })
