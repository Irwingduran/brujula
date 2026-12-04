import { registrarDiagnostico } from "@/lib/comercial/events"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { ejecutarPipelineDiagnostico } from "@/lib/diagnostico/pipeline"
import { FormularioCamposSchema } from "@/lib/diagnostico/schemas"
import { prepararEntradaPipeline } from "@/lib/diagnostico/entrada"
import { extraerChunksDeDiagnostico } from "@/lib/rag/auto-improve"
import { sendDiagnosticoEmailOnce } from "@/lib/diagnostico/send-email"
import { limitDiagnosticoStream } from "@/lib/rate-limit"
import { getClientIp } from "@/lib/http/client-ip"
import { encargarSiProcede } from "@/lib/validador/encargar"

function eventStream(data: unknown): string {
  return `data: ${JSON.stringify(data)}\n\n`
}

export async function POST(request: Request) {
  const { success } = await limitDiagnosticoStream(getClientIp(request))
  if (!success) {
    return NextResponse.json({ error: "Demasiados intentos. Espera un momento." }, { status: 429 })
  }

  try {
    const body = await request.json()
    const { formData, leadId } = body

    if (!formData) {
      return NextResponse.json({ error: "formData es requerido" }, { status: 400 })
    }

    const parsed = FormularioCamposSchema.safeParse(formData)
    if (!parsed.success) {
      return NextResponse.json({ error: "Datos inválidos" }, { status: 400 })
    }

    // Evidencia guardada al crear el lead + visita de expo si la hubo.
    const { campos, evidence } = await prepararEntradaPipeline(parsed.data, leadId)

    const encoder = new TextEncoder()
    const stream = new ReadableStream({
      async start(controller) {
        const sendEvent = (paso: number, total: number, descripcion: string) => {
          controller.enqueue(encoder.encode(eventStream({ tipo: "progreso", paso, total, descripcion })))
        }

        try {
          const startTime = Date.now()

          sendEvent(1, 7, "Preparando tu diagnóstico")
          const resultado = await ejecutarPipelineDiagnostico(campos, sendEvent, evidence)

          const durationMs = Date.now() - startTime
          let validando = false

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

              // Si la visita del agente ya había llegado (enlace precargado),
              // el negocio acaba de completar los dos lados: encargo
              // automático a Estocolmo (interruptor y guardas en
              // encargarSiProcede; nunca tira el diagnóstico). Si salió,
              // el evento `completado` avisa al wizard que espere la
              // validación en vez de pintar el resultado de inmediato.
              try {
                const auto = await encargarSiProcede(leadId)
                validando = auto.encargado
                console.info(`[diagnostico] validación automática ${leadId}: ${auto.encargado ? auto.motivo : `no (${auto.motivo})`}`)
              } catch (e) {
                console.error(`[diagnostico] validación automática ${leadId} falló:`, e)
              }

              extraerChunksDeDiagnostico(resultado, null, leadId)
                .then((stats) =>
                  console.log(
                    `Auto-mejora: ${stats.insertados} chunks insertados de ${stats.candidatos} candidatos`,
                  ),
                )
                .catch((e) => console.warn("Auto-mejora falló (no bloqueante):", e))
            }
          }

          controller.enqueue(
            encoder.encode(
              eventStream({
                tipo: "completado",
                ...resultado,
                pipeline_version: "v2",
                pipeline_duration_ms: durationMs,
                validando,
              }),
            ),
          )
        } catch (error) {
          console.error("Error en stream de diagnóstico:", error)
          controller.enqueue(
            encoder.encode(
              eventStream({
                tipo: "error",
                mensaje: "No pudimos completar el análisis. Intenta de nuevo.",
                ...(process.env.NODE_ENV === "development" && error instanceof Error
                  ? { detalle: error.message }
                  : {}),
              }),
            ),
          )
        }

        controller.close()
      },
    })

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    })
  } catch {
    return NextResponse.json({ error: "Error iniciando el análisis" }, { status: 500 })
  }
}
