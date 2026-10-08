import { NextResponse } from "next/server"
import { limitResultAccess } from "@/lib/rate-limit"
import { getClientIp } from "@/lib/http/client-ip"
import { prisma } from "@/lib/prisma"
import { resolvePublicResultAccess } from "@/lib/public-result-access"
import { setDiagnosisExtensionAccessCookie } from "@/lib/diagnosis-extension/session-cookie"
import { isExtensionEventType } from "@/lib/diagnosis-extension/analytics"

/** Canjea una capacidad de URL por una cookie httpOnly para la Fase 2A. */
export async function POST(request: Request) {
  const { success } = await limitResultAccess(getClientIp(request))
  if (!success) {
    return NextResponse.json({ error: "Demasiados intentos. Espera un momento." }, { status: 429 })
  }

  try {
    const body = await request.json()
    const token = typeof body?.token === "string" ? body.token : ""
    const access = await resolvePublicResultAccess(token)
    if (!access) return NextResponse.json({ error: "Enlace inválido o revocado" }, { status: 404 })

    if (body?.event !== undefined) {
      if (!isExtensionEventType(body.event)) {
        return NextResponse.json({ error: "Evento inválido" }, { status: 400 })
      }
      await prisma.diagnosisExtensionEvent.create({
        data: { lead_id: access.lead_id, event_type: body.event },
      })
      return NextResponse.json({ ok: true })
    }

    await prisma.$transaction([
      prisma.diagnosisExtensionEvent.create({
        data: { lead_id: access.lead_id, event_type: "extension_choice_continue" },
      }),
      prisma.publicResultAccess.update({
        where: { id: access.id },
        data: { last_used_at: new Date() },
      }),
    ])
    await setDiagnosisExtensionAccessCookie(token)
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "No pudimos validar el enlace" }, { status: 400 })
  }
}
