import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/auth/require-admin"

// GET /api/leads/[id] — Solo admin: detalle completo del lead.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin()
  if (denied) return denied

  try {
    const { id } = await params
    const lead = await prisma.lead.findUnique({
      where: { id },
      include: {
        contacto_comercial: { select: { id: true, etapa: true, siguiente_accion: true, siguiente_fecha: true } },
        validaciones: {
          orderBy: { created_at: "desc" },
          select: {
            id: true, estado: true, created_at: true, enviado_at: true, recibido_at: true,
            publicado_at: true, revisado_at: true, revision_comentario: true, errores: true,
            version_catalogo: true, duracion_s: true, resultado: true,
          },
        },
      },
    })
    
    if (!lead) {
      return NextResponse.json({ error: "Lead no encontrado" }, { status: 404 })
    }
    return NextResponse.json(lead)
  } catch (error) {
    console.error("Error al obtener lead:", error)
    return NextResponse.json({ error: "Error al obtener lead" }, { status: 500 })
  }
}

// PATCH /api/leads/[id] — Solo admin: actualizar pipeline, notas o diagnostico_ia
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin()
  if (denied) return denied

  try {
    const { id } = await params
    const body = await request.json()

    // La fecha histórica y el tablero anterior no constituyen confirmación.
    if (body.estado_pipeline === "llamada_agendada" || body.llamada_agendada_at !== undefined) {
      return NextResponse.json({ error: "Confirma la videollamada con fecha y nota en Contactos y seguimiento." }, { status: 400 })
    }
    if (body.estado_pipeline !== undefined && await prisma.contactoComercial.findUnique({ where: { lead_id: id } })) {
      return NextResponse.json({ error: "Este lead tiene seguimiento comercial. Cambia su etapa desde Contactos y seguimiento para conservar el historial y la siguiente acción." }, { status: 409 })
    }
    // Whitelist of fields that can be updated via PATCH
    const allowedFields = [
      "estado_pipeline",
      "notas_freelancer",
      "llamada_agendada_at",
      "enlace_reunion",
      "diagnostico_ia",
      "briefing_profesional",
    ] as const

    const updateData: Record<string, unknown> = {}
    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        updateData[field] = body[field]
      }
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json(
        { error: "No hay campos válidos para actualizar" },
        { status: 400 }
      )
    }

    const lead = await prisma.lead.update({
      where: { id },
      data: {
        ...updateData,
        ultima_actividad_at: new Date(),
      },
    })
    return NextResponse.json(lead)
  } catch (error) {
    console.error("Error al actualizar lead:", error)
    return NextResponse.json({ error: "Error al actualizar lead" }, { status: 500 })
  }
}
