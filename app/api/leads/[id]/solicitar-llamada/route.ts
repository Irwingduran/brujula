import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { sendSolicitudLlamadaNotification } from "@/lib/email"
import { limitLeadLlamada } from "@/lib/rate-limit"
import { getClientIp } from "@/lib/http/client-ip"

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    // Cada solicitud manda un correo al admin.
    const { success } = await limitLeadLlamada(id, getClientIp(request))
    if (!success) {
      return NextResponse.json({ error: "Demasiados intentos. Espera un momento." }, { status: 429 })
    }
    const body = await request.json()
    const { telefono, source } = body

    // Con calendario (lib/agenda.ts) la persona elige el horario en Google y
    // aquí sólo queda constancia de que lo abrió; la cita real no pasa por
    // la app. Sin calendario llega su disponibilidad en texto libre.
    const viaCalendario = body.via === "calendario"
    if (!viaCalendario && (!body.preferencia_horaria || typeof body.preferencia_horaria !== "string")) {
      return NextResponse.json(
        { error: "preferencia_horaria es requerida" },
        { status: 400 },
      )
    }
    const preferencia_horaria: string = viaCalendario
      ? "Abrió el calendario de citas desde su diagnóstico"
      : body.preferencia_horaria

    // DATA-012: el teléfono es opcional en el Lead; esta ruta es uno de
    // los puntos donde puede llegar tarde, editado en el propio modal de
    // solicitud de llamada. No se sobrescribe con vacío si no se envía.
    const telefonoTrim = typeof telefono === "string" ? telefono.trim() : undefined

    const lead = await prisma.lead.findUnique({ where: { id } })
    if (!lead) {
      return NextResponse.json({ error: "Lead no encontrado" }, { status: 404 })
    }

    const ahora = new Date()

    await prisma.$transaction(async (tx) => {
      await tx.lead.update({
        where: { id },
        data: {
          llamada_solicitada_at: ahora,
          notas_llamada: preferencia_horaria,
          ...(telefonoTrim ? { telefono: telefonoTrim } : {}),
        },
      })
      await tx.lead.updateMany({
        where: { id, estado_pipeline: { in: ["wizard_completado", "email_enviado"] } },
        data: { estado_pipeline: "llamada_solicitada" },
      })
      const contacto = await tx.contactoComercial.findUnique({ where: { lead_id: id } })
      if (contacto) {
        const requiereRevision = !["cerrado", "declinado", "pausado", "videollamada_confirmada", "propuesta", "contrato"].includes(contacto.etapa)
        const changed = await tx.contactoComercial.updateMany({ where: { id: contacto.id, version: contacto.version }, data: {
          version: { increment: 1 },
          ...(requiereRevision ? {
            etapa: "intervencion_humana", siguiente_tipo: "interna",
            siguiente_accion: "Revisar solicitud de llamada y confirmar disponibilidad",
            siguiente_fecha: ahora,
          } : {}),
        } })
        if (changed.count !== 1) throw new Error("El contacto cambió durante la solicitud")
        await tx.eventoComercial.create({ data: {
          contacto_id: contacto.id,
          request_id: `solicitud:${crypto.randomUUID()}`, tipo: "solicitud_llamada",
          nota: preferencia_horaria,
          estado: { confirmada: false, requiereRevision },
        } })
      }
      if (source === "extension_choice") {
        const extension = await tx.diagnosisExtensionSession.findUnique({
          where: { lead_id: id },
          select: { id: true },
        })
        await tx.diagnosisExtensionEvent.create({
          data: {
            lead_id: id,
            session_id: extension?.id,
            event_type: "extension_call_requested",
          },
        })
      }
    })

    sendSolicitudLlamadaNotification({
      nombre: lead.nombre,
      email: lead.email,
      telefono: telefonoTrim || lead.telefono || "",
      industria: lead.industria,
      preferencia_horaria,
      via_calendario: viaCalendario,
      id: lead.id,
      score_total: (lead.score as { total?: number } | null)?.total,
      cupon: lead.cupon,
    }).catch((e) => console.error("Error enviando notificación de llamada:", e))

    return NextResponse.json({
      success: true,
      llamada_solicitada_at: ahora.toISOString(),
      confirmada: false,
    })
  } catch (error) {
    console.error("Error en solicitar-llamada:", error)
    return NextResponse.json(
      { error: "No pudimos procesar tu solicitud. Intenta de nuevo." },
      { status: 500 },
    )
  }
}
