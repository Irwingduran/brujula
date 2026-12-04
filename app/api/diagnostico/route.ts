import { registrarDiagnostico } from "@/lib/comercial/events"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { ejecutarPipelineDiagnostico } from "@/lib/diagnostico/pipeline"
import { FormularioCamposSchema } from "@/lib/diagnostico/schemas"
import { prepararEntradaPipeline } from "@/lib/diagnostico/entrada"
import { sendDiagnosticoEmailOnce } from "@/lib/diagnostico/send-email"
import { assignSuggestedServices } from "@/lib/servicios/suggester"
import { requireAdmin } from "@/lib/auth/require-admin"
import { encargarSiProcede } from "@/lib/validador/encargar"

// SEC-010: corre el pipeline completo (varias llamadas a OpenAI) y con un
// leadId reescribe su diagnóstico. La app pública usa /api/diagnostico/stream;
// esta ruta queda sólo para el admin.
export async function POST(request: Request) {
  const denied = await requireAdmin()
  if (denied) return denied

  try {
    const body = await request.json()
    const { formData, leadId } = body

    if (!formData) {
      return NextResponse.json({ error: "formData es requerido" }, { status: 400 })
    }

    const parsed = FormularioCamposSchema.safeParse(formData)
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos inválidos", detalles: parsed.error.flatten() }, { status: 400 })
    }

    // Evidencia guardada al crear el lead + visita de expo si la hubo.
    const { campos, evidence } = await prepararEntradaPipeline(parsed.data, leadId)

    const resultado = await ejecutarPipelineDiagnostico(campos, undefined, evidence)
    const durationMs = Date.now() - (body._startTime || Date.now())

    if (leadId) {
      let persisted = false
      try {
        await prisma.lead.update({
          where: { id: leadId },
          data: {
            diagnostico_v2: resultado as object,
            segmento_diagnostico: resultado.clasificacion.segmento,
            madurez_digital: resultado.clasificacion.madurezDigital,
            perfil_riesgo: resultado.clasificacion.perfilRiesgo,
            sintomas_json: resultado.sintomas as object[],
            acciones_json: resultado.acciones as object[],
            pipeline_version: "v2",
            pipeline_duration_ms: durationMs,
          },
        })
        persisted = true

        // Sugerir servicios automáticamente según industria y dolores
        await assignSuggestedServices(
          leadId,
          parsed.data.industria,
          parsed.data.dolores_principales,
          parsed.data.urgencia,
          parsed.data.presupuesto,
        )
      } catch (e) {
        console.error("Error guardando diagnóstico en DB:", e)
      }

      if (persisted) {
        try {
          await registrarDiagnostico(leadId).catch(e => console.error("Error registrando hito comercial:", e))
          const emailStatus = await sendDiagnosticoEmailOnce(leadId, resultado)
          if (emailStatus !== "sent" && emailStatus !== "already_sent") {
            console.warn(`Diagnóstico persistido, pero correo no enviado: ${emailStatus}`)
          }
        } catch (emailError) {
          console.error("Error enviando el diagnóstico por correo:", emailError)
        }

        // Si la visita del agente ya había llegado, el negocio acaba de
        // completar los dos lados: encargo automático a Estocolmo (interruptor
        // y guardas en encargarSiProcede; nunca tira el diagnóstico).
        try {
          const auto = await encargarSiProcede(leadId)
          console.info(`[diagnostico] validación automática ${leadId}: ${auto.encargado ? auto.motivo : `no (${auto.motivo})`}`)
        } catch (e) {
          console.error(`[diagnostico] validación automática ${leadId} falló:`, e)
        }
      }
    }

    return NextResponse.json({
      ...resultado,
      pipeline_version: "v2",
      pipeline_duration_ms: durationMs,
    })
  } catch (error) {
    console.error("Error en /api/diagnostico:", error)
    return NextResponse.json(
      { error: "No pudimos completar el análisis. Intenta de nuevo." },
      { status: 500 },
    )
  }
}
