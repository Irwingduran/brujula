import { BrevoClient, BrevoError, BrevoTimeoutError } from "@getbrevo/brevo"
import { HORIZONTE_LABEL, horizonteDe } from "@/lib/diagnostico/horizonte"
import type { DiagnosticoResult } from "@/lib/diagnostico/schemas"
import type { DiagnosticoDisplay } from "@/lib/diagnostico/compat"
import type { ExtendedDiagnosisResult } from "@/lib/diagnosis-extension/result"
import { getPublicSymptomLabel } from "@/lib/diagnostico/symptoms-catalog"
import { CUPONES } from "@/lib/origen"
import { AGENDA_URL } from "@/lib/agenda"

// Inicializar cliente solo si la API key está disponible
function getBrevoClient() {
  if (!process.env.BREVO_API_KEY) {
    return null
  }
  return new BrevoClient({ apiKey: process.env.BREVO_API_KEY })
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]!)
}

function firstName(nombre: string): string {
  return nombre.trim().split(/\s+/)[0] || ""
}

/**
 * Invitación a la sesión al pie de los correos de diagnóstico. Con calendario
 * configurado la persona agenda sola; si no, responde y se coordina a mano.
 */
function veamosJuntosHtml(): string {
  const invitacion = AGENDA_URL
    ? `<a href="${AGENDA_URL}" style="color: #1E40AF;">agenda 20 minutos</a> el día que te acomode`
    : "responde este correo y platicamos 20 minutos"
  return `
      <p style="color: #64748B; font-size: 14px; margin-top: 24px;">
        Si quieres que lo veamos juntos, ${invitacion}. Sin compromiso.
      </p>`
}

export type EmailSendFailureCode =
  | "email_not_configured"
  | "email_provider_rejected"
  | "email_provider_timeout"
  | "email_provider_unavailable"

export class EmailSendError extends Error {
  constructor(
    public readonly code: EmailSendFailureCode,
    public readonly status: number,
    message: string,
    public readonly providerStatus?: number,
  ) {
    super(message)
    this.name = "EmailSendError"
  }
}

function requireEmailConfiguration() {
  if (!process.env.BREVO_API_KEY || !process.env.FROM_EMAIL) {
    throw new EmailSendError(
      "email_not_configured",
      503,
      "El envío de correo no está configurado.",
    )
  }
}

function toEmailSendError(error: unknown): EmailSendError {
  if (error instanceof EmailSendError) return error

  if (error instanceof BrevoTimeoutError) {
    return new EmailSendError(
      "email_provider_timeout",
      504,
      "El proveedor de correo tardó demasiado en responder.",
    )
  }

  if (error instanceof BrevoError) {
    const providerStatus = typeof error.statusCode === "number" ? error.statusCode : undefined
    return new EmailSendError(
      "email_provider_rejected",
      providerStatus && providerStatus >= 500 ? 502 : 422,
      "El proveedor de correo rechazó el envío.",
      providerStatus,
    )
  }

  return new EmailSendError(
    "email_provider_unavailable",
    502,
    "No fue posible comunicarse con el proveedor de correo.",
  )
}

interface LeadEmailData {
  nombre: string
  email: string
  id: string
  publicResultToken: string
  diagnostico: DiagnosticoResult
}

export type DiagnosticoEmailStatus = "sent" | "not_configured"

interface HotLeadData {
  nombre: string
  email: string
  telefono?: string | null // DATA-012: opcional, puede no existir todavía al momento de esta notificación
  id: string
  industria: string
  score: { total: number }
}

export async function sendDiagnosticoEmail(lead: LeadEmailData): Promise<DiagnosticoEmailStatus> {
  const client = getBrevoClient()
  if (!client) {
    console.warn("BREVO_API_KEY no configurada, saltando envío del diagnóstico")
    return "not_configured"
  }

  const baseUrl = (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/$/, "")
  const resultadoUrl = `${baseUrl}/resultado/${encodeURIComponent(lead.publicResultToken)}`
  const fromEmail = process.env.FROM_EMAIL || "hola@brujula.digital"
  const fromName = process.env.FROM_NAME || "Brújula"
  const resumen = escapeHtml(lead.diagnostico.redaccion.resumen)
  const hallazgo = lead.diagnostico.findings[0]
  const primerPaso = lead.diagnostico.redaccion.planDeAccion[0]
  const nombre = escapeHtml(firstName(lead.nombre))
  const hallazgoHtml = hallazgo
    ? `
      <div style="background: #EFF6FF; border-radius: 8px; padding: 20px; margin: 24px 0;">
        <h3 style="margin: 0 0 8px; color: #1E40AF;">Lo primero que vimos</h3>
        <p style="margin: 0; font-size: 17px; font-weight: bold;">${escapeHtml(hallazgo.title)}</p>
        <p style="margin: 8px 0 0; color: #475569;">${escapeHtml(hallazgo.summary)}</p>
      </div>`
    : ""
  const primerPasoHtml = primerPaso
    ? `<p style="margin: 0 0 20px; color: #475569;"><strong>Por dónde empezar:</strong> ${escapeHtml(primerPaso.paso)}. ${escapeHtml(primerPaso.descripcion)}</p>`
    : ""
  // Presencia exterior: el veredicto y hasta 3 cosas que fallan, tal como en
  // la tarjeta de la expo. Es lo primero porque es lo más concreto.
  const presencia = lead.diagnostico.presencia
  const presenciaMalos = presencia?.hallazgos.filter((h) => h.tono !== "good").slice(0, 3) ?? []
  const presenciaHtml = presencia && presencia.key !== "sin_datos"
    ? `
      <div style="background: #FFF7ED; border-left: 4px solid #F59E0B; border-radius: 8px; padding: 20px; margin: 24px 0;">
        <p style="margin: 0 0 4px; font-size: 12px; font-weight: bold; color: #B45309; text-transform: uppercase; letter-spacing: .04em;">Cómo te ve un cliente nuevo</p>
        <p style="margin: 0; font-size: 18px; font-weight: bold; color: #1E293B;">${escapeHtml(presencia.titulo)}</p>
        <p style="margin: 8px 0 0; color: #475569; line-height: 1.5;">${escapeHtml(presencia.frase)}</p>
        ${presenciaMalos.length ? `<ul style="margin: 12px 0 0; padding-left: 20px; color: #334155; line-height: 1.5;">${presenciaMalos.map((h) => `<li>${escapeHtml(h.texto)}</li>`).join("")}</ul>` : ""}
      </div>`
    : ""

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #334155;">
      <h2 style="color: #1E40AF;">Hola ${nombre},</h2>
      <p>Ya está tu diagnóstico. Esto es lo que vimos.</p>
      ${presenciaHtml}
      <p style="color: #475569; line-height: 1.6;">${resumen}</p>
      ${hallazgoHtml}
      ${primerPasoHtml}
      <a href="${resultadoUrl}"
         style="display: inline-block; background: #1E40AF; color: white; padding: 14px 28px;
                border-radius: 8px; text-decoration: none; font-weight: bold; margin: 4px 0 16px;">
        Ver tu diagnóstico completo →
      </a>
      ${veamosJuntosHtml()}
      <hr style="border: none; border-top: 1px solid #E2E8F0; margin: 24px 0;" />
      <p style="color: #94A3B8; font-size: 12px;">Brújula · Te buscamos como te buscaría un cliente nuevo</p>
    </div>
  `

  await client.transactionalEmails.sendTransacEmail({
    subject: `Tu diagnóstico está listo, ${firstName(lead.nombre)} — Brújula`,
    sender: { email: fromEmail, name: fromName },
    to: [{ email: lead.email, name: lead.nombre }],
    htmlContent,
  })

  return "sent"
}

interface DiagnosticoCompletoEmailData {
  nombre: string
  email: string
  publicResultToken: string
  diagnostico: DiagnosticoDisplay
  extendido: ExtendedDiagnosisResult
}

const H2 = 'style="margin: 32px 0 12px; font-size: 18px; color: #1E40AF;"'
const CARD = 'style="border: 1px solid #E2E8F0; border-radius: 8px; padding: 14px 16px; margin: 0 0 10px;"'
const MUTED = 'style="margin: 6px 0 0; color: #475569; line-height: 1.5; font-size: 14px;"'

/**
 * Diagnóstico completo (base + extendido) para quien terminó el diagnóstico a
 * fondo. A diferencia de `sendDiagnosticoEmail`, aquí va todo el contenido en
 * el cuerpo: es el documento que el dueño quiere guardar o reenviar.
 */
export function renderDiagnosticoCompletoHtml(data: DiagnosticoCompletoEmailData): string {
  const baseUrl = (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/$/, "")
  const resultadoUrl = `${baseUrl}/resultado/${encodeURIComponent(data.publicResultToken)}`
  const nombre = escapeHtml(firstName(data.nombre))
  const { diagnostico, extendido } = data

  const presencia = diagnostico.presencia
  const presenciaHtml = presencia && presencia.key !== "sin_datos"
    ? `
      <div style="background: #FFF7ED; border-left: 4px solid #F59E0B; border-radius: 8px; padding: 20px; margin: 24px 0;">
        <p style="margin: 0 0 4px; font-size: 12px; font-weight: bold; color: #B45309; text-transform: uppercase; letter-spacing: .04em;">Cómo te ve un cliente nuevo</p>
        <p style="margin: 0; font-size: 18px; font-weight: bold; color: #1E293B;">${escapeHtml(presencia.titulo)}</p>
        <p style="margin: 8px 0 0; color: #475569; line-height: 1.5;">${escapeHtml(presencia.frase)}</p>
        ${presencia.hallazgos.length ? `<ul style="margin: 12px 0 0; padding-left: 20px; color: #334155; line-height: 1.5;">${presencia.hallazgos.map((h) => `<li>${h.tono === "good" ? "✅" : h.tono === "mid" ? "⚠️" : "❌"} ${escapeHtml(h.texto)}</li>`).join("")}</ul>` : ""}
      </div>`
    : ""

  const hallazgosHtml = diagnostico.findings.map((f) => `
      <div ${CARD}>
        <p style="margin: 0; font-weight: bold; color: #1E293B;">${escapeHtml(f.title)}</p>
        <p ${MUTED}>${escapeHtml(f.summary)}</p>
        <p ${MUTED}><strong>Qué te cuesta:</strong> ${escapeHtml(f.businessImpact)}</p>
      </div>`).join("")

  const planHtml = diagnostico.redaccion.planDeAccion.map((p, i) => `
      <div ${CARD}>
        <p style="margin: 0; font-weight: bold; color: #1E293B;">${HORIZONTE_LABEL[horizonteDe(p.urgencia, i)]}: ${escapeHtml(p.paso)}</p>
        <p ${MUTED}>${escapeHtml(p.descripcion)}</p>
        ${p.medida ? `<p ${MUTED}><strong>Cómo sabrás si funcionó:</strong> ${escapeHtml(p.medida)}</p>` : ""}
      </div>`).join("")

  const prioridadesHtml = extendido.priorities.map((p) => `
      <div style="background: #EFF6FF; border-radius: 8px; padding: 14px 16px; margin: 0 0 10px;">
        <p style="margin: 0; font-size: 12px; font-weight: bold; color: #1E40AF;">Prioridad ${p.rank}</p>
        <p style="margin: 4px 0 0; font-weight: bold; color: #1E293B;">${escapeHtml(p.title)}</p>
        <p ${MUTED}>${escapeHtml(p.reason)}</p>
      </div>`).join("")

  const canalesHtml = extendido.priorityChannels.length
    ? `<h2 ${H2}>Canales a ordenar y medir</h2>${extendido.priorityChannels.map((c) => `
      <div ${CARD}>
        <p style="margin: 0; font-weight: bold; color: #1E293B;">${escapeHtml(c.channel)}</p>
        <p ${MUTED}>${escapeHtml(c.rationale)}</p>
      </div>`).join("")}`
    : ""

  const metrica = extendido.baselineMetric
  const metricaHtml = `
      <div ${CARD}>
        <p style="margin: 0; font-weight: bold; color: #1E293B;">${escapeHtml(metrica.name)}</p>
        <p ${MUTED}>${metrica.baselineStatus === "por_medir" ? "Aún no hay línea base: comienza a registrarla." : "Dato declarado: conviértelo en un registro consistente."} ${escapeHtml(metrica.collectionCadence)}.</p>
      </div>`

  const accionesHtml = extendido.actions.map((a) => `
      <div ${CARD}>
        <p style="margin: 0; font-weight: bold; color: #1E293B;">${a.priority}. ${escapeHtml(a.title)}</p>
        <p ${MUTED}>${escapeHtml(a.description)}</p>
      </div>`).join("")

  const dudasHtml = extendido.uncertainties.map((u) => `
      <p style="margin: 0 0 10px; color: #334155; line-height: 1.5; font-size: 14px;">${escapeHtml(u.description)}<br /><strong>Próximo dato:</strong> ${escapeHtml(u.nextData)}</p>`).join("")

  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #334155;">
      <h2 style="color: #1E40AF;">Hola ${nombre},</h2>
      <p>Aquí tienes tu diagnóstico completo: la lectura inicial y el diagnóstico a fondo, en un solo lugar para que lo guardes o lo compartas con tu equipo.</p>

      <h2 ${H2}>1. Diagnóstico inicial</h2>
      ${presenciaHtml}
      <p style="color: #475569; line-height: 1.6;">${escapeHtml(diagnostico.redaccion.resumen)}</p>
      ${hallazgosHtml ? `<h3 style="margin: 20px 0 10px; font-size: 16px; color: #1E293B;">Lo que vimos</h3>${hallazgosHtml}` : ""}
      <h3 style="margin: 20px 0 10px; font-size: 16px; color: #1E293B;">Qué hacer</h3>
      ${planHtml}

      <h2 ${H2}>2. Diagnóstico a fondo</h2>
      <p style="color: #475569; line-height: 1.6;">${escapeHtml(extendido.summary)}</p>
      <h3 style="margin: 20px 0 10px; font-size: 16px; color: #1E293B;">Qué priorizar ahora</h3>
      ${prioridadesHtml}
      ${canalesHtml}
      <h3 style="margin: 20px 0 10px; font-size: 16px; color: #1E293B;">Primera métrica</h3>
      ${metricaHtml}
      <h3 style="margin: 20px 0 10px; font-size: 16px; color: #1E293B;">Tus 3 siguientes acciones</h3>
      ${accionesHtml}
      <div style="background: #FFFBEB; border: 1px solid #FDE68A; border-radius: 8px; padding: 16px; margin: 20px 0;">
        <p style="margin: 0 0 10px; font-weight: bold; color: #92400E;">Lo que aún conviene confirmar</p>
        ${dudasHtml}
      </div>
      <p style="color: #94A3B8; font-size: 12px; line-height: 1.5;">${extendido.limitations.map(escapeHtml).join(" ")}</p>

      <a href="${resultadoUrl}"
         style="display: inline-block; background: #1E40AF; color: white; padding: 14px 28px;
                border-radius: 8px; text-decoration: none; font-weight: bold; margin: 16px 0;">
        Ver tu diagnóstico en línea →
      </a>
      ${veamosJuntosHtml()}
      <hr style="border: none; border-top: 1px solid #E2E8F0; margin: 24px 0;" />
      <p style="color: #94A3B8; font-size: 12px;">Brújula · Te buscamos como te buscaría un cliente nuevo</p>
    </div>
  `
}

export async function sendDiagnosticoCompletoEmail(data: DiagnosticoCompletoEmailData): Promise<DiagnosticoEmailStatus> {
  const client = getBrevoClient()
  if (!client) {
    console.warn("BREVO_API_KEY no configurada, saltando envío del diagnóstico completo")
    return "not_configured"
  }

  const fromEmail = process.env.FROM_EMAIL || "hola@brujula.digital"
  const fromName = process.env.FROM_NAME || "Brújula"

  try {
    await client.transactionalEmails.sendTransacEmail({
      subject: `Tu diagnóstico completo, ${firstName(data.nombre)} — Brújula`,
      sender: { email: fromEmail, name: fromName },
      to: [{ email: data.email, name: data.nombre }],
      htmlContent: renderDiagnosticoCompletoHtml(data),
    })
  } catch (error) {
    throw toEmailSendError(error)
  }

  return "sent"
}

interface LlamadaRequestData {
  nombre: string
  email: string
  telefono?: string | null
  industria: string
  preferencia_horaria: string
  /** Abrió el calendario de citas (lib/agenda.ts): la cita, si la confirmó, está en Google Calendar. */
  via_calendario?: boolean
  id: string
  score_total?: number
  cupon?: string | null
}

interface PropuestaData {
  nombre: string
  email: string
  id: string
  publicResultToken: string
  industria: string
  tamano_empresa: string
  diagnostico_texto: string
  sintomas?: { sintomaId: string; score: number; evidencia: string }[]
  plan_accion?: { paso: string; descripcion: string; urgencia: string }[]
  score_texto?: string
  servicio_recomendado?: string
  servicio_titulo?: string
  rango_precio?: string
  beneficios?: string[]
}

export async function sendSolicitudLlamadaNotification(lead: LlamadaRequestData) {
  const client = getBrevoClient()
  if (!client || !process.env.ADMIN_NOTIFICATION_EMAIL) {
    console.warn("BREVO_API_KEY o ADMIN_NOTIFICATION_EMAIL no configurada, saltando notificación")
    return
  }

  const baseUrl = process.env.NEXTAUTH_URL || "http://localhost:3000"
  const fromEmail = process.env.FROM_EMAIL || "hola@brujula.digital"
  const fromName = process.env.FROM_NAME || "Brújula"

  const titulo = lead.via_calendario ? "📅 Abrió el calendario" : "📞 Solicitud de llamada"
  const intro = lead.via_calendario
    ? `${lead.nombre} abrió tu calendario de citas desde su diagnóstico. Si la cita está en tu Google Calendar, ya quedó; si no aparece, no la confirmó y vale la pena escribirle.`
    : `${lead.nombre} quiere agendar una llamada.`

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #1E40AF;">${titulo}</h2>
      <p style="color: #64748B;">${intro}</p>
      <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
        <tr><td style="padding: 8px; color: #94A3B8;">Nombre</td><td style="padding: 8px; font-weight: bold;">${lead.nombre}</td></tr>
        <tr><td style="padding: 8px; color: #94A3B8;">Email</td><td style="padding: 8px;">${lead.email}</td></tr>
        <tr><td style="padding: 8px; color: #94A3B8;">Teléfono</td><td style="padding: 8px;">${lead.telefono ? escapeHtml(lead.telefono) : "No proporcionado"}</td></tr>
        <tr><td style="padding: 8px; color: #94A3B8;">Industria</td><td style="padding: 8px;">${lead.industria}</td></tr>
        ${lead.score_total ? `<tr><td style="padding: 8px; color: #94A3B8;">Score</td><td style="padding: 8px; font-weight: bold;">${lead.score_total}/100</td></tr>` : ""}
        ${lead.via_calendario ? "" : `<tr><td style="padding: 8px; color: #94A3B8;">Disponibilidad</td><td style="padding: 8px; font-style: italic;">${escapeHtml(lead.preferencia_horaria)}</td></tr>`}
        ${lead.cupon ? `<tr><td style="padding: 8px; color: #94A3B8;">Cupón</td><td style="padding: 8px; font-weight: bold; color: #7C3AED;">${escapeHtml(lead.cupon)}${CUPONES[lead.cupon]?.beneficio ? ` · ${CUPONES[lead.cupon].beneficio}` : ""}</td></tr>` : ""}
      </table>
      <a href="${baseUrl}/admin" 
         style="display: inline-block; background: #1E40AF; color: white; padding: 14px 28px; 
                border-radius: 8px; text-decoration: none; font-weight: bold; margin-top: 16px;">
        Ver en CRM →
      </a>
    </div>
  `

  await client.transactionalEmails.sendTransacEmail({
    subject: `${titulo} — ${lead.nombre} — ${lead.industria}`,
    sender: { email: fromEmail, name: fromName },
    to: [{ email: process.env.ADMIN_NOTIFICATION_EMAIL }],
    htmlContent,
  })
}

export async function sendPropuestaEmail(lead: PropuestaData): Promise<"sent"> {
  requireEmailConfiguration()

  const client = getBrevoClient()
  if (!client) {
    throw new EmailSendError(
      "email_not_configured",
      503,
      "El envío de correo no está configurado.",
    )
  }

  const baseUrl = process.env.NEXTAUTH_URL || "http://localhost:3000"
  const propuestaUrl = `${baseUrl}/resultado/${encodeURIComponent(lead.publicResultToken)}`
  const fromEmail = process.env.FROM_EMAIL || "hola@brujula.digital"
  const fromName = process.env.FROM_NAME || "Brújula"

  const sintomasHtml = lead.sintomas?.length
    ? `
    <div style="margin: 16px 0;">
      <h3 style="color: #1E40AF; margin: 0 0 8px;">🔍 Síntomas detectados</h3>
      ${lead.sintomas.map((s) => `
        <div style="background: #F8FAFC; border-radius: 6px; padding: 12px; margin-bottom: 8px; border-left: 4px solid #3B82F6;">
          <p style="margin: 0; font-weight: bold; color: #1E293B;">${escapeHtml(getPublicSymptomLabel(s.sintomaId))}</p>
          <p style="margin: 4px 0 0; color: #64748B; font-size: 14px;">${escapeHtml(s.evidencia)}</p>
          <p style="margin: 4px 0 0; color: #94A3B8; font-size: 12px;">Severidad: ${s.score}/5</p>
        </div>
      `).join("")}
    </div>`
    : ""

  const planHtml = lead.plan_accion?.length
    ? `
    <div style="margin: 16px 0;">
      <h3 style="color: #1E40AF; margin: 0 0 8px;">📋 Tu plan de acción</h3>
      ${lead.plan_accion.map((a) => `
        <div style="background: #EFF6FF; border-radius: 6px; padding: 12px; margin-bottom: 8px;">
          <p style="margin: 0; font-weight: bold; color: #1E40AF;">${a.paso}</p>
          <p style="margin: 4px 0 0; color: #475569; font-size: 14px;">${a.descripcion}</p>
          <p style="margin: 4px 0 0; color: #94A3B8; font-size: 12px; text-transform: capitalize;">${a.urgencia}</p>
        </div>
      `).join("")}
    </div>`
    : ""

  const beneficiosHtml = lead.beneficios?.length
    ? `
    <div style="margin: 16px 0;">
      <h3 style="color: #1E40AF; margin: 0 0 8px;">✅ Beneficios clave</h3>
      ${lead.beneficios.map((b) => `
        <div style="display: flex; align-items: flex-start; gap: 8px; margin-bottom: 8px;">
          <span style="color: #16A34A; font-size: 18px;">✓</span>
          <span style="color: #475569; font-size: 14px;">${b}</span>
        </div>
      `).join("")}
    </div>`
    : ""

  const servicioNombre = lead.servicio_recomendado || lead.servicio_titulo
  const servicioHtml = servicioNombre
    ? `
    <div style="background: #F0FDF4; border-radius: 8px; padding: 16px; margin: 16px 0;">
      <h3 style="margin: 0 0 8px; color: #166534;">💼 Servicio recomendado</h3>
      <p style="margin: 0; font-size: 18px; font-weight: bold; color: #15803D;">${escapeHtml(servicioNombre)}</p>
      ${lead.rango_precio ? `<p style="margin: 8px 0 0; color: #475569;"><strong>Inversión:</strong> ${escapeHtml(lead.rango_precio)}</p>` : ""}
    </div>`
    : ""

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #334155;">
      <h2 style="color: #1E40AF;">Hola ${lead.nombre.split(" ")[0]},</h2>
      <p>Aquí está tu propuesta completa basada en el diagnóstico que completaste.</p>

      <div style="background: #EFF6FF; border-radius: 8px; padding: 16px; margin: 16px 0;">
        <p style="margin: 0; color: #475569; font-size: 15px; line-height: 1.5;">${lead.diagnostico_texto}</p>
        ${lead.score_texto ? `<p style="margin: 8px 0 0; font-weight: bold; color: #1E40AF;">${lead.score_texto}</p>` : ""}
      </div>

      ${beneficiosHtml}
      ${sintomasHtml}
      ${planHtml}
      ${servicioHtml}

      <a href="${propuestaUrl}" 
         style="display: inline-block; background: #1E40AF; color: white; padding: 14px 28px; 
                border-radius: 8px; text-decoration: none; font-weight: bold; margin: 16px 0;">
        Ver diagnóstico completo en línea →
      </a>

      <p style="color: #64748B; font-size: 14px;">
        ¿Prefieres hablar con un especialista?
        ${AGENDA_URL
          ? `<a href="${AGENDA_URL}" style="color: #1E40AF;">Agenda 20 minutos</a> el día que te acomode.`
          : `<a href="${propuestaUrl}" style="color: #1E40AF;">Agenda una llamada gratuita</a> desde tu diagnóstico.`}
      </p>

      <hr style="border: none; border-top: 1px solid #E2E8F0; margin: 24px 0;" />
      <p style="color: #94A3B8; font-size: 12px;">
        Brújula · Te buscamos como te buscaría un cliente nuevo<br/>
        Si tienes dudas, responde este correo.
      </p>
    </div>
  `

  try {
    await client.transactionalEmails.sendTransacEmail({
      subject: `Tu propuesta completa, ${lead.nombre.split(" ")[0]} — Brújula`,
      sender: { email: fromEmail, name: fromName },
      to: [{ email: lead.email, name: lead.nombre }],
      htmlContent,
    })
  } catch (error) {
    throw toEmailSendError(error)
  }

  return "sent"
}

export async function sendReunionLinkEmail(data: {
  nombre: string
  email: string
  enlace_reunion: string
  id: string
}) {
  const client = getBrevoClient()
  if (!client) {
    console.warn("BREVO_API_KEY no configurada, saltando envío de link de reunión")
    return
  }

  const baseUrl = process.env.NEXTAUTH_URL || "http://localhost:3000"
  const fromEmail = process.env.FROM_EMAIL || "hola@brujula.digital"
  const fromName = process.env.FROM_NAME || "Brújula"
  const resultadoUrl = `${baseUrl}/resultado/${data.id}`

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #334155;">
      <h2 style="color: #1E40AF;">Hola ${data.nombre.split(" ")[0]},</h2>
      <p>Tu reunión con nuestro equipo está confirmada.</p>

      <div style="background: #EFF6FF; border-radius: 12px; padding: 24px; margin: 24px 0; text-align: center; border: 2px solid #BFDBFE;">
        <p style="margin: 0 0 8px; color: #64748B; font-size: 14px;">Enlace para conectarte a la reunión:</p>
        <a href="${data.enlace_reunion}"
           style="display: inline-block; background: #1E40AF; color: white; padding: 14px 32px;
                  border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 16px; margin: 8px 0;">
          Entrar a la reunión →
        </a>
        <p style="margin: 12px 0 0; color: #94A3B8; font-size: 12px; word-break: break-all;">
          Si el botón no funciona, copia este enlace:<br/>
          <a href="${data.enlace_reunion}" style="color: #1E40AF; font-size: 12px;">${data.enlace_reunion}</a>
        </p>
      </div>

      <p style="color: #64748B; font-size: 14px;">
        Tips para tu reunión:<br/>
        • Conéctate 2 minutos antes<br/>
        • Ten a la mano tu diagnóstico<br/>
        • Prepara tus preguntas
      </p>

      <a href="${resultadoUrl}"
         style="display: inline-block; background: #F1F5F9; color: #475569; padding: 10px 20px;
                border-radius: 8px; text-decoration: none; font-size: 13px; margin-top: 16px;">
        Ver mi diagnóstico →
      </a>

      <hr style="border: none; border-top: 1px solid #E2E8F0; margin: 24px 0;" />
      <p style="color: #94A3B8; font-size: 12px;">
        Brújula · Te buscamos como te buscaría un cliente nuevo<br/>
        ¿Problemas con el enlace? Responde este correo.
      </p>
    </div>
  `

  await client.transactionalEmails.sendTransacEmail({
    subject: `🔗 Tu reunión está lista, ${data.nombre.split(" ")[0]} — Brújula`,
    sender: { email: fromEmail, name: fromName },
    to: [{ email: data.email, name: data.nombre }],
    htmlContent,
  })
}

export async function sendHotLeadNotification(lead: HotLeadData) {
  const client = getBrevoClient()
  if (!client || !process.env.ADMIN_NOTIFICATION_EMAIL) {
    console.warn("BREVO_API_KEY o ADMIN_NOTIFICATION_EMAIL no configurada, saltando notificación")
    return
  }

  const baseUrl = process.env.NEXTAUTH_URL || "http://localhost:3000"
  const fromEmail = process.env.FROM_EMAIL || "hola@brujula.digital"
  const fromName = process.env.FROM_NAME || "Brújula"

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #DC2626;">🔴 Nuevo lead HOT</h2>
      <table style="width: 100%; border-collapse: collapse;">
        <tr><td style="padding: 8px; color: #94A3B8;">Nombre</td><td style="padding: 8px; font-weight: bold;">${lead.nombre}</td></tr>
        <tr><td style="padding: 8px; color: #94A3B8;">Email</td><td style="padding: 8px;">${lead.email}</td></tr>
        <tr><td style="padding: 8px; color: #94A3B8;">Teléfono</td><td style="padding: 8px;">${lead.telefono ? escapeHtml(lead.telefono) : "No proporcionado"}</td></tr>
        <tr><td style="padding: 8px; color: #94A3B8;">Industria</td><td style="padding: 8px;">${lead.industria}</td></tr>
        <tr><td style="padding: 8px; color: #94A3B8;">Score</td><td style="padding: 8px; font-weight: bold; color: #DC2626;">${lead.score.total}/100</td></tr>
      </table>
      <a href="${baseUrl}/admin" 
         style="display: inline-block; background: #DC2626; color: white; padding: 14px 28px; 
                border-radius: 8px; text-decoration: none; font-weight: bold; margin-top: 16px;">
        Ver en CRM →
      </a>
    </div>
  `

  await client.transactionalEmails.sendTransacEmail({
    subject: `🔴 Lead HOT — ${lead.nombre} (Score: ${lead.score.total})`,
    sender: { email: fromEmail, name: fromName },
    to: [{ email: process.env.ADMIN_NOTIFICATION_EMAIL }],
    htmlContent,
  })
}
