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
 * complete el diagnóstico.
 *
 * EXCEPCIÓN, desde el PR A: el login de admin NO degrada a "permitido" en
 * producción. Es de bajo volumen y es el activo más sensible, así que vale más
 * que falle de forma ruidosa que quedarse sin freno sin que nadie lo note. Esa
 * decisión vive en `decidirLogin` (lib/auth/login-limite.ts), no aquí.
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
// ── Cupos del login de admin (M-2) ────────────────────────────────────────
// El login real es POST /api/auth/callback/credentials, que el matcher del
// middleware no cubre: el límite se aplica dentro de authorize().
//
// Son dos niveles a propósito, porque hay dos amenazas distintas:
//   · adivinar la contraseña de una cuenta, y
//   · dejar al dueño fuera de su propio panel a voluntad.
// Un solo cupo global por correo frena lo primero y habilita lo segundo:
// cualquiera gasta los intentos de tu cuenta desde cualquier IP y te deja
// fuera. Así que el cupo duro es por correo+IP (quien falla se bloquea a sí
// mismo) y el global por correo no bloquea a todos: solo cierra la puerta a
// las IPs que nunca han entrado bien con esa cuenta.
//
// Las llaves van hasheadas: el correo con SHA-256 y la IP con HMAC
// (lib/auth/login-limite.ts). Ni el correo ni la IP se guardan en claro.
//
// Valores SUGERIDOS, pendientes de confirmar con el dueño. Están aquí, juntos,
// para poder cambiarlos en un solo lugar.
export const CUPOS_LOGIN = {
  /** Intentos por IP y por minuto; cuenta todos, no solo los fallos. */
  porIpPorMinuto: 10,
  /** Fallos por correo+IP cada 15 minutos. Este sí bloquea. */
  fallosPorCorreoIp: 5,
  /** Fallos por correo y por hora. Al pasarse, solo entran IPs conocidas. */
  fallosPorCorreoPorHora: 20,
  /** Cuánto se recuerda una IP desde la que ya se entró bien. */
  diasDeIpConocida: 30,
} as const

const adminLoginLimiter = createLimiter("admin-login", CUPOS_LOGIN.porIpPorMinuto, "1 m")
const adminLoginCorreoIpLimiter = createLimiter("admin-login-correo-ip", CUPOS_LOGIN.fallosPorCorreoIp, "15 m")
const adminLoginCorreoLimiter = createLimiter("admin-login-correo", CUPOS_LOGIN.fallosPorCorreoPorHora, "1 h")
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

/** Cuánto le queda a una llave sin consumir cupo. `null` = no hay limitador. */
async function restante(limitador: Ratelimit | null, llave: string) {
  if (!limitador) return null
  const { remaining } = await limitador.getRemaining(llave)
  return remaining
}

/**
 * ¿Se puede intentar? Solo LEE los contadores, no los consume: un intento solo
 * gasta cupo si falla (`registrarFalloLogin`). Así, equivocarse cinco veces
 * cuesta cinco, pero entrar bien no cuesta nada.
 *
 * `ipConocida` es la llave de escape del cupo global: pasado el tope por hora,
 * solo entran las IPs desde las que ya se entró bien con esa cuenta, para que
 * un tercero no pueda dejar fuera al dueño.
 */
export async function puedeIntentarLogin(
  llaveCorreoIp: string,
  llaveCorreo: string,
  ipConocida: boolean,
) {
  const porCorreoIp = await restante(adminLoginCorreoIpLimiter, llaveCorreoIp)
  if (porCorreoIp !== null && porCorreoIp <= 0) return { permitido: false, motivo: "correo_ip" as const }

  const porCorreo = await restante(adminLoginCorreoLimiter, llaveCorreo)
  if (porCorreo !== null && porCorreo <= 0 && !ipConocida) {
    return { permitido: false, motivo: "correo_global" as const }
  }
  return { permitido: true, motivo: null }
}

/** Un fallo consume los dos cupos de fallos. */
export async function registrarFalloLogin(llaveCorreoIp: string, llaveCorreo: string) {
  await Promise.all([
    limit(adminLoginCorreoIpLimiter, llaveCorreoIp),
    limit(adminLoginCorreoLimiter, llaveCorreo),
  ])
}

/**
 * Entrar bien olvida los fallos de esa IP para esa cuenta y marca la IP como
 * conocida. El cupo global NO se reinicia: su función es poner techo a los
 * intentos de una cuenta, y lo que la abre es precisamente ser IP conocida.
 */
export async function registrarLoginExitoso(
  llaveCorreoIp: string,
  llaveCorreo: string,
  llaveIp: string,
) {
  await adminLoginCorreoIpLimiter?.resetUsedTokens(llaveCorreoIp)
  if (redis) {
    await redis.set(llaveDeIpConocida(llaveCorreo, llaveIp), 1, {
      ex: CUPOS_LOGIN.diasDeIpConocida * 24 * 60 * 60,
    })
  }
}

/** ¿Esta IP ya entró bien con esta cuenta en los últimos 30 días? */
export async function esIpConocida(llaveCorreo: string, llaveIp: string) {
  if (!redis) return false
  return (await redis.exists(llaveDeIpConocida(llaveCorreo, llaveIp))) === 1
}

/** Sin correo ni IP en claro: las dos partes llegan ya hasheadas. */
function llaveDeIpConocida(llaveCorreo: string, llaveIp: string) {
  return `login:ip-conocida:${llaveCorreo}:${llaveIp}`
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

