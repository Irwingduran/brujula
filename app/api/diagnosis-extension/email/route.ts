import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { resolvePublicResultAccess } from "@/lib/public-result-access"
import { getDiagnosisExtensionAccessToken } from "@/lib/diagnosis-extension/session-cookie"
import { ExtendedDiagnosisResultSchema } from "@/lib/diagnosis-extension/result"
import { parseDiagnosticoForDisplay } from "@/lib/diagnostico/compat"
import { limitDiagnosisExtensionEmail } from "@/lib/rate-limit"
import { EmailSendError, sendDiagnosticoCompletoEmail } from "@/lib/email"

export const runtime = "nodejs"

/** "i***@dominio.com": confirma a qué correo se envió sin exponerlo completo en pantalla. */
function maskEmail(email: string) {
  const [user, domain] = email.split("@")
  if (!user || !domain) return email
  return `${user[0]}${"*".repeat(Math.max(2, user.length - 1))}@${domain}`
}

/**
 * Envía por correo el diagnóstico completo (inicial + a fondo) al dueño del
 * lead autorizado por la cookie de extensión. Sólo cuando la sesión está
 * completada; el token de la cookie es la misma capacidad pública de resultado,
 * así que sirve también para el enlace "ver en línea" del correo.
 */
export async function POST() {
  try {
    const token = await getDiagnosisExtensionAccessToken()
    const access = token ? await resolvePublicResultAccess(token) : null
    if (!token || !access) return NextResponse.json({ error: "Tu enlace de diagnóstico ya no es válido." }, { status: 401 })

    const session = await prisma.diagnosisExtensionSession.findUnique({ where: { lead_id: access.lead_id } })
    if (!session || session.estado !== "completada") {
      return NextResponse.json({ error: "Termina el diagnóstico a fondo para recibirlo por correo." }, { status: 409 })
    }

    const limited = await limitDiagnosisExtensionEmail(session.id)
    if (!limited.success) return NextResponse.json({ error: "Ya te lo enviamos hace poco. Revisa tu bandeja o intenta en una hora." }, { status: 429 })

    const extendido = ExtendedDiagnosisResultSchema.safeParse(session.resultado_extendido)
    const diagnostico = parseDiagnosticoForDisplay(access.lead.diagnostico_v2, access.lead_id)
    if (!extendido.success || !diagnostico) {
      return NextResponse.json({ error: "No pudimos preparar tu diagnóstico para enviarlo." }, { status: 500 })
    }

    const status = await sendDiagnosticoCompletoEmail({
      nombre: access.lead.nombre,
      email: access.lead.email,
      publicResultToken: token,
      diagnostico,
      extendido: extendido.data,
    })
    if (status === "not_configured") {
      return NextResponse.json({ error: "El envío de correo no está disponible por ahora." }, { status: 503 })
    }

    await prisma.diagnosisExtensionEvent.create({
      data: { lead_id: access.lead_id, session_id: session.id, event_type: "extension_email_sent" },
    })

    return NextResponse.json({ ok: true, email: maskEmail(access.lead.email) })
  } catch (error) {
    if (error instanceof EmailSendError) {
      return NextResponse.json({ error: "No pudimos enviar el correo. Intenta de nuevo en unos minutos." }, { status: error.status })
    }
    console.error("Error enviando diagnóstico completo:", error)
    return NextResponse.json({ error: "No pudimos enviar el correo." }, { status: 500 })
  }
}
