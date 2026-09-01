import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { createPublicResultAccess } from "@/lib/public-result-access"
import { sendPropuestaEmail, EmailSendError } from "@/lib/email"
import { DiagnosticoFinalSchema } from "@/lib/diagnostico/schemas"

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await request.json().catch(() => ({}))
    const source = body?.source === "result_primary_cta" ? body.source : undefined

    const lead = await prisma.lead.findUnique({ where: { id } })
    if (!lead) {
      return NextResponse.json({ error: "Lead no encontrado" }, { status: 404 })
    }

    const isV2 = lead.pipeline_version === "v2"

    let diagnostico_texto = ""
    let sintomas: { sintomaId: string; score: number; evidencia: string }[] | undefined
    let plan_accion: { paso: string; descripcion: string; urgencia: string }[] | undefined
    let score_texto: string | undefined
    let beneficios: string[] | undefined
    let servicio_titulo: string | undefined

    if (isV2 && lead.diagnostico_v2) {
      const parsedV2 = DiagnosticoFinalSchema.safeParse(lead.diagnostico_v2)
      if (!parsedV2.success) {
        console.error("Diagnóstico v2 inválido al enviar propuesta:", {
          leadId: id,
          issues: parsedV2.error.issues.map((issue) => issue.path.join(".")),
        })
        return NextResponse.json(
          { error: "El diagnóstico no está completo para enviarse.", code: "diagnosis_incomplete" },
          { status: 422 },
        )
      }

      const v2 = parsedV2.data
      diagnostico_texto = v2.redaccion.resumen
      sintomas = v2.sintomas
      plan_accion = v2.redaccion.planDeAccion
      score_texto = v2.redaccion.scoreTexto
    } else {
      const legacy = lead.diagnostico as {
        diagnostico_texto?: string
        descripcion?: string
        beneficios?: string[]
        titulo_servicio?: string
      } | null
      const legacyIA = lead.diagnostico_ia as {
        diagnostico_texto?: string
        beneficios?: string[]
        plan_30_60_90?: { dia_30: string; dia_60: string; dia_90: string }
      } | null

      const texto = legacyIA?.diagnostico_texto ?? legacy?.diagnostico_texto ?? legacy?.descripcion ?? ""
      diagnostico_texto = texto

      beneficios = legacyIA?.beneficios ?? legacy?.beneficios
      servicio_titulo = legacy?.titulo_servicio

      if (legacyIA?.plan_30_60_90) {
        const p = legacyIA.plan_30_60_90
        plan_accion = [
          { paso: "Primeros 30 días", descripcion: p.dia_30, urgencia: "inmediata" },
          { paso: "Siguientes 60 días", descripcion: p.dia_60, urgencia: "corto" },
          { paso: "Meta a 90 días", descripcion: p.dia_90, urgencia: "largo" },
        ]
      }
    }

    const briefing = lead.briefing_profesional as {
      propuesta_sugerida?: {
        servicio_primario?: string
        rango_precio_sugerido?: string
        roi_argumento?: string
      }
    } | null

    const nombre = lead.nombre || ""

    try {
      const publicResultToken = await createPublicResultAccess(lead.id)
      await sendPropuestaEmail({
        nombre,
        email: lead.email,
        id: lead.id,
        publicResultToken,
        industria: lead.industria,
        tamano_empresa: lead.tamano_empresa,
        diagnostico_texto,
        sintomas,
        plan_accion,
        score_texto,
        beneficios,
        servicio_titulo,
        servicio_recomendado: briefing?.propuesta_sugerida?.servicio_primario,
        rango_precio: briefing?.propuesta_sugerida?.rango_precio_sugerido,
        // No se envía roi_estimado: era un string libre de IA sin evidencia,
        // en contradicción con la regla de no prometer cifras de retorno
        // (ver lib/landing-content.ts). Ver docs/tasks/CHANGELOG.md, BUG-007.
      })
    } catch (error) {
      if (error instanceof EmailSendError) {
        const incidentId = crypto.randomUUID()
        console.error("Error de proveedor al enviar propuesta:", {
          incidentId,
          leadId: id,
          code: error.code,
          providerStatus: error.providerStatus,
        })
        return NextResponse.json(
          {
            error: "No pudimos enviar la propuesta. Intenta de nuevo.",
            code: error.code,
            incidentId,
            providerStatus: error.providerStatus,
          },
          { status: error.status },
        )
      }
      throw error
    }

    const ahora = new Date()
    await prisma.$transaction(async (tx) => {
      await tx.lead.update({
        where: { id },
        data: { propuesta_enviada_at: ahora },
      })
      if (source) {
        const extension = await tx.diagnosisExtensionSession.findUnique({
          where: { lead_id: id },
          select: { id: true },
        })
        await tx.diagnosisExtensionEvent.create({
          data: {
            lead_id: id,
            session_id: extension?.id,
            event_type: "extension_proposal_requested",
          },
        })
      }
    })

    return NextResponse.json({
      success: true,
      propuesta_enviada_at: ahora.toISOString(),
      email: lead.email,
    })
  } catch (error) {
    console.error("Error en enviar-propuesta:", error)
    return NextResponse.json(
      { error: "No pudimos enviar la propuesta. Intenta de nuevo." },
      { status: 500 },
    )
  }
}
