import { Ratelimit } from "@upstash/ratelimit"
import { redis } from "./redis"

/**
 * Limitadores de tasa compartidos, respaldados por Upstash Redis.
 *
 * DATA-011 / DEC-019: sustituye el rate limit en memoria de `middleware.ts`
 * (que no persiste entre invocaciones serverless) y añade los límites
 * nuevos para `WizardSession`.
 *
 * Umbrales iniciales, sin tráfico real que los calibre todavía
 * (ver docs/tasks/CHANGELOG.md, Fase 2):
 * - Creación de sesión de wizard: 5 por IP cada 10 minutos.
 * - Actualización de una sesión existente: 30 por sesión cada 10 minutos.
 * - Login de admin: 10 por IP cada minuto (mismo umbral que tenía el
 *   limitador en memoria que se retira en middleware.ts).
 * - Llamadas de IA del wizard público (pain-points, questions, website,
 *   presencia, diagnóstico, briefing): cada una se dispara 1-2 veces por
 *   persona en un diagnóstico normal; 10 por IP cada 10 minutos deja pasar
 *   reintentos legítimos sin abrir la puerta a quemar tokens en bucle
 *   (ver docs/tasks/PLAN-MEJORAS-APP.md #2).
 *
 * Si Redis no está configurado, cada `limit()` degrada a "permitido" en
 * vez de bloquear: un rate limiter caído nunca debe impedir que alguien
 * complete el diagnóstico o inicie sesión.
 */

const ALLOWED_WHEN_UNCONFIGURED = {
  success: true,
  limit: 0,
  remaining: 0,
  reset: 0,
} as const

function createLimiter(prefix: string, tokens: number, window: `${number} ${"s" | "m" | "h"}`) {
  if (!redis) return null

  return new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(tokens, window),
    prefix: `ratelimit:${prefix}`,
  })
}

const wizardSessionCreateLimiter = createLimiter("wizard-session-create", 5, "10 m")
const wizardSessionPatchLimiter = createLimiter("wizard-session-patch", 30, "10 m")
const adminLoginLimiter = createLimiter("admin-login", 10, "1 m")
// El login real es POST /api/auth/callback/credentials, que el matcher del
// middleware no cubre: el límite se aplica dentro de authorize(). Además del
// cupo por IP hay uno por correo, para que repartir el ataque entre IPs no
// deje una cuenta expuesta. La llave va hasheada (ver lib/auth/login-limite.ts).
const adminLoginPorEmailLimiter = createLimiter("admin-login-email", 5, "15 m")
const aiPainPointsLimiter = createLimiter("ai-pain-points", 10, "10 m")
const aiQuestionsLimiter = createLimiter("ai-questions", 10, "10 m")
const aiDiagnosisFallbackLimiter = createLimiter("ai-diagnosis-fallback", 10, "10 m")
const aiBriefingLimiter = createLimiter("ai-briefing", 10, "10 m")
const websiteAnalyzeLimiter = createLimiter("website-analyze", 10, "10 m")
const presenciaAnalyzeLimiter = createLimiter("presencia-analyze", 10, "10 m")
const diagnosticoStreamLimiter = createLimiter("diagnostico-stream", 5, "10 m")
const leadCreateLimiter = createLimiter("lead-create", 10, "10 m")
// Rutas públicas por leadId (CHANGELOG, «Rutas públicas por leadId sin límite»).
// Las que mandan correo se limitan por lead, para no llenar el buzón de nadie,
// y por IP, para no recorrer muchos leads gastando la cuota de Brevo.
const leadEmailPorLeadLimiter = createLimiter("lead-email-lead", 3, "1 h")
const leadEmailPorIpLimiter = createLimiter("lead-email-ip", 10, "1 h")
const leadLlamadaPorLeadLimiter = createLimiter("lead-llamada-lead", 3, "1 h")
const leadLlamadaPorIpLimiter = createLimiter("lead-llamada-ip", 10, "1 h")
const leadTrackLimiter = createLimiter("lead-track", 60, "10 m")

async function limit(limiter: Ratelimit | null, identifier: string) {
  if (!limiter) return ALLOWED_WHEN_UNCONFIGURED
  return limiter.limit(identifier)
}

/** Creación de una `WizardSession` nueva. Identificador: IP. */
export function limitWizardSessionCreate(ip: string) {
  return limit(wizardSessionCreateLimiter, ip)
}

/** Actualización (`PATCH`) de una `WizardSession` existente. Identificador: id de sesión. */
export function limitWizardSessionPatch(sessionId: string) {
  return limit(wizardSessionPatchLimiter, sessionId)
}

/** Intento de login de admin. Identificador: IP. */
export function limitAdminLogin(ip: string) {
  return limit(adminLoginLimiter, ip)
}

/**
 * Intento de login de admin por cuenta. Identificador: SHA-256 del correo en
 * minúsculas, nunca el correo en claro (`llaveDeEmail` en
 * lib/auth/login-limite.ts). Sugerido: 5 cada 15 minutos.
 */
export function limitAdminLoginPorEmail(llaveDelEmail: string) {
  return limit(adminLoginPorEmailLimiter, llaveDelEmail)
}

/**
 * Olvida los intentos fallidos de una cuenta. Se llama al autenticar bien, para
 * que a quien se equivocó cuatro veces y entró a la quinta no le quede una
 * penalización colgando.
 */
export async function reiniciarLoginPorEmail(llaveDelEmail: string) {
  await adminLoginPorEmailLimiter?.resetUsedTokens(llaveDelEmail)
}

/**
 * Si hay un almacén compartido detrás de los limitadores. Lo necesita el login
 * de admin, que es el único que NO degrada a «permitido» en producción: tiene
 * que poder distinguir «el limitador dijo que sí» de «no había limitador».
 */
export function hayAlmacenDeLimites() {
  return redis !== null
}

/** Personalizar desafíos por industria (paso 1). Identificador: IP. */
export function limitAiPainPoints(ip: string) {
  return limit(aiPainPointsLimiter, ip)
}

/** Generar preguntas adaptativas (paso 3, rondas 1 y 2). Identificador: IP. */
export function limitAiQuestions(ip: string) {
  return limit(aiQuestionsLimiter, ip)
}

/** Diagnóstico de respaldo cuando falla el pipeline v2 (paso 4). Identificador: IP. */
export function limitAiDiagnosisFallback(ip: string) {
  return limit(aiDiagnosisFallbackLimiter, ip)
}

/** Generar el briefing profesional al terminar el wizard. Identificador: IP. */
export function limitAiBriefing(ip: string) {
  return limit(aiBriefingLimiter, ip)
}

/** Analizar el sitio web indicado en el paso 1. Identificador: IP. */
export function limitWebsiteAnalyze(ip: string) {
  return limit(websiteAnalyzeLimiter, ip)
}

/** Buscar la presencia del negocio en Google (paso 1). Identificador: IP. */
export function limitPresenciaAnalyze(ip: string) {
  return limit(presenciaAnalyzeLimiter, ip)
}

/** Pipeline completo de diagnóstico (el más costoso: varias llamadas al LLM). Identificador: IP. */
export function limitDiagnosticoStream(ip: string) {
  return limit(diagnosticoStreamLimiter, ip)
}

/** Crear un lead desde el wizard. Identificador: IP. */
export function limitLeadCreate(ip: string) {
  return limit(leadCreateLimiter, ip)
}

// Pasa sólo si pasan todos los limitadores; se detiene en el primero que niega.
async function limitAll(checks: [Ratelimit | null, string][]) {
  for (const [limiter, identifier] of checks) {
    const result = await limit(limiter, identifier)
    if (!result.success) return result
  }
  return ALLOWED_WHEN_UNCONFIGURED
}

/** Mandar el diagnóstico completo por correo. 3 por lead y 10 por IP cada hora. */
export function limitLeadEmail(leadId: string, ip: string) {
  return limitAll([[leadEmailPorLeadLimiter, leadId], [leadEmailPorIpLimiter, ip]])
}

/** Solicitar una llamada (avisa por correo al admin). 3 por lead y 10 por IP cada hora. */
export function limitLeadLlamada(leadId: string, ip: string) {
  return limitAll([[leadLlamadaPorLeadLimiter, leadId], [leadLlamadaPorIpLimiter, ip]])
}

/** Eventos de comportamiento del resultado. Identificador: IP. */
export function limitLeadTrack(ip: string) {
  return limit(leadTrackLimiter, ip)
}

