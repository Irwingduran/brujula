import { prisma } from "@/lib/prisma"
import { sendHotLeadNotification } from "@/lib/email"
import { NextResponse } from "next/server"
import { limitLeadTrack } from "@/lib/rate-limit"
import { getClientIp } from "@/lib/http/client-ip"

// POST /api/leads/[id]/track — Registrar eventos de tracking
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { success } = await limitLeadTrack(getClientIp(request))
  if (!success) {
    return NextResponse.json({ error: "Demasiados intentos. Espera un momento." }, { status: 429 })
  }

  try {
    const { id } = await params
    const { evento, valor } = await request.json()
    // eventos posibles: "visita_propuesta" | "email_abierto" | "feedback_diagnostico"

    const lead = await prisma.lead.findUnique({ where: { id } })
    if (!lead) {
      return NextResponse.json({ error: "No encontrado" }, { status: 404 })
    }

    const updates: Record<string, unknown> = {
      ultima_actividad_at: new Date(),
      ultima_visita_at: new Date(),
    }

    if (evento === "visita_propuesta") {
      updates.visitas_propuesta = (lead.visitas_propuesta ?? 0) + 1
      updates.score_dinamico = (lead.score_dinamico ?? 0) + 15
    }
    if (evento === "email_abierto") {
      updates.emails_abiertos = (lead.emails_abiertos ?? 0) + 1
      updates.score_dinamico = (lead.score_dinamico ?? 0) + 10
    }
    if (evento === "feedback_diagnostico") {
      updates.feedback_diagnostico = valor === "positivo" ? "positivo" : "negativo"
      updates.feedback_diagnostico_at = new Date()
    }

    // Re-clasificar si el score dinámico empuja al lead a HOT
    const scoreBase = (lead.score as { total: number } | null)?.total ?? 0
    const scoreTotal = scoreBase + (updates.score_dinamico as number)
    const wasNotHot = lead.segmento !== "HOT"

    if (scoreTotal >= 70 && wasNotHot) {
      updates.segmento = "HOT"
    }

    const updated = await prisma.lead.update({
      where: { id },
      data: updates,
    })

    // Notificar al admin si el lead acaba de cambiar a HOT
    if (updates.segmento === "HOT" && wasNotHot) {
      try {
        await sendHotLeadNotification({
          nombre: lead.nombre,
          email: lead.email,
          telefono: lead.telefono,
          id: lead.id,
          industria: lead.industria,
          score: { total: scoreTotal },
        })
      } catch (e) {
        console.error("Error notificando lead HOT:", e)
      }
    }

    // Solo la confirmación: esta ruta es pública (basta el enlace del
    // resultado) y antes devolvía el lead completo —correo, teléfono, notas
    // internas, score— a quien la llamara. Los dos consumidores
    // (components/shared/tracking-pixel.tsx y
    // components/diagnosis/v2-diagnosis-summary.tsx) ignoran el cuerpo.
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("Error de tracking:", error)
    return NextResponse.json({ error: "Error de tracking" }, { status: 500 })
  }
}
