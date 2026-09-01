import { NextResponse } from "next/server"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { resolvePublicResultAccess } from "@/lib/public-result-access"
import { getDiagnosisExtensionAccessToken } from "@/lib/diagnosis-extension/session-cookie"
import {
  EXTENSION_QUESTION_PLAN,
  ExtensionAnswerSchema,
  type ExtensionQuestion,
  validateExtensionAnswer,
} from "@/lib/diagnosis-extension/questions"
import { limitDiagnosisExtensionCreate, limitDiagnosisExtensionPatch } from "@/lib/rate-limit"
import { generateExtendedDiagnosis } from "@/lib/diagnosis-extension/result"

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000

type StoredAnswer = { questionId: string; value: string | string[] }

function getClientIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-real-ip")
    || "127.0.0.1"
}

async function getAuthorizedLeadId() {
  const token = await getDiagnosisExtensionAccessToken()
  if (!token) return null
  const access = await resolvePublicResultAccess(token)
  return access?.lead_id ?? null
}

function publicSession(session: {
  estado: string
  version: number
  pregunta_actual: number
  preguntas_totales: number
  question_plan_json: unknown
  respuestas_json: unknown
  resultado_extendido: unknown
  completed_at: Date | null
}) {
  const plan = session.question_plan_json as ExtensionQuestion[]
  return {
    estado: session.estado,
    version: session.version,
    preguntaActual: session.pregunta_actual,
    preguntasTotales: session.preguntas_totales,
    question: session.estado === "completada" ? null : plan[session.pregunta_actual] ?? null,
    respuestas: session.respuestas_json,
    resultado: session.resultado_extendido,
    completedAt: session.completed_at?.toISOString() ?? null,
  }
}

/** Crea o reanuda una única sesión por Lead. No acepta leadId en URL ni cuerpo. */
export async function POST(request: Request) {
  try {
    const ip = getClientIp(request)
    const limited = await limitDiagnosisExtensionCreate(ip)
    if (!limited.success) return NextResponse.json({ error: "Demasiados intentos. Espera un momento." }, { status: 429 })

    const leadId = await getAuthorizedLeadId()
    if (!leadId) return NextResponse.json({ error: "Tu enlace de diagnóstico ya no es válido." }, { status: 401 })

    const existing = await prisma.diagnosisExtensionSession.findUnique({ where: { lead_id: leadId } })
    if (existing) {
      if (existing.estado !== "completada" && existing.expires_at < new Date()) {
        return NextResponse.json({ error: "La sesión de diagnóstico extendido venció." }, { status: 410 })
      }
      // Promueve resultados provisionales v1 ya completados al formato
      // accionable v2 sin pedir de nuevo las siete respuestas.
      if (existing.estado === "completada" && existing.result_version !== "fase-2a-v2") {
        const lead = await prisma.lead.findUnique({ where: { id: leadId }, select: { diagnostico_v2: true } })
        const generated = await generateExtendedDiagnosis(lead?.diagnostico_v2, existing.respuestas_json as unknown as StoredAnswer[])
        const refreshed = await prisma.diagnosisExtensionSession.update({
          where: { id: existing.id },
          data: {
            resultado_extendido: generated.result as unknown as Prisma.InputJsonValue,
            evidencia_json: generated.evidence as unknown as Prisma.InputJsonValue,
            result_version: "fase-2a-v2",
          },
        })
        return NextResponse.json(publicSession(refreshed))
      }
      if (existing.estado !== "completada") {
        const resumed = await prisma.$transaction(async (tx) => {
          await tx.diagnosisExtensionEvent.create({
            data: {
              lead_id: leadId,
              session_id: existing.id,
              event_type: "extension_resumed",
              question_index: existing.pregunta_actual,
              question_id: (existing.question_plan_json as ExtensionQuestion[])[existing.pregunta_actual]?.id,
            },
          })
          return tx.diagnosisExtensionSession.update({
            where: { id: existing.id },
            data: { last_activity_at: new Date() },
          })
        })
        return NextResponse.json(publicSession(resumed))
      }
      return NextResponse.json(publicSession(existing))
    }

    const now = new Date()
    const expiresAt = new Date(now.getTime() + THIRTY_DAYS_MS)
    const session = await prisma.diagnosisExtensionSession.create({
      data: {
        lead_id: leadId,
        expires_at: expiresAt,
        purge_at: expiresAt,
        preguntas_totales: EXTENSION_QUESTION_PLAN.length,
        question_plan_json: EXTENSION_QUESTION_PLAN as unknown as Prisma.InputJsonValue,
        events: {
          create: [
            { lead_id: leadId, event_type: "extension_started", question_index: 0, question_id: EXTENSION_QUESTION_PLAN[0]?.id },
            { lead_id: leadId, event_type: "extension_question_viewed", question_index: 0, question_id: EXTENSION_QUESTION_PLAN[0]?.id },
          ],
        },
      },
    })
    return NextResponse.json(publicSession(session), { status: 201 })
  } catch (error) {
    console.error("Error creando diagnóstico extendido:", error)
    return NextResponse.json({ error: "No pudimos iniciar el diagnóstico extendido." }, { status: 500 })
  }
}

/** Consulta el progreso de la sesión autorizada por cookie/capacidad. */
export async function GET() {
  try {
    const leadId = await getAuthorizedLeadId()
    if (!leadId) return NextResponse.json({ error: "Tu enlace de diagnóstico ya no es válido." }, { status: 401 })
    const session = await prisma.diagnosisExtensionSession.findUnique({ where: { lead_id: leadId } })
    if (!session) return NextResponse.json({ error: "No existe un diagnóstico extendido todavía." }, { status: 404 })
    if (session.estado !== "completada" && session.expires_at < new Date()) {
      return NextResponse.json({ error: "La sesión de diagnóstico extendido venció." }, { status: 410 })
    }
    return NextResponse.json(publicSession(session))
  } catch (error) {
    console.error("Error consultando diagnóstico extendido:", error)
    return NextResponse.json({ error: "No pudimos recuperar el diagnóstico extendido." }, { status: 500 })
  }
}

/** Persiste sólo la siguiente respuesta del plan congelado, con concurrencia optimista. */
export async function PATCH(request: Request) {
  try {
    const leadId = await getAuthorizedLeadId()
    if (!leadId) return NextResponse.json({ error: "Tu enlace de diagnóstico ya no es válido." }, { status: 401 })

    const session = await prisma.diagnosisExtensionSession.findUnique({ where: { lead_id: leadId } })
    if (!session) return NextResponse.json({ error: "No existe un diagnóstico extendido todavía." }, { status: 404 })
    if (session.estado === "completada") return NextResponse.json(publicSession(session))
    if (session.expires_at < new Date()) return NextResponse.json({ error: "La sesión de diagnóstico extendido venció." }, { status: 410 })

    const limited = await limitDiagnosisExtensionPatch(session.id)
    if (!limited.success) return NextResponse.json({ error: "Demasiados intentos. Espera un momento." }, { status: 429 })

    const body = await request.json()
    const expectedVersion = body?.expectedVersion
    if (!Number.isInteger(expectedVersion)) {
      return NextResponse.json({ error: "Versión inválida." }, { status: 400 })
    }
    if (expectedVersion !== session.version) {
      return NextResponse.json({ error: "El progreso cambió en otra pestaña. Actualiza e inténtalo de nuevo." }, { status: 409 })
    }

    if (body?.action === "back") {
      if (session.pregunta_actual === 0) {
        return NextResponse.json({ error: "Ya estás en la primera pregunta." }, { status: 400 })
      }

      const persisted = await prisma.$transaction(async (tx) => {
        const update = await tx.diagnosisExtensionSession.updateMany({
          where: { id: session.id, version: expectedVersion },
          data: {
            pregunta_actual: session.pregunta_actual - 1,
            last_activity_at: new Date(),
            version: { increment: 1 },
          },
        })
        if (update.count !== 1) return false
        const previousQuestion = (session.question_plan_json as ExtensionQuestion[])[session.pregunta_actual - 1]
        await tx.diagnosisExtensionEvent.create({
          data: {
            lead_id: leadId,
            session_id: session.id,
            event_type: "extension_back",
            question_index: session.pregunta_actual - 1,
            question_id: previousQuestion?.id,
          },
        })
        return true
      })
      if (!persisted) return NextResponse.json({ error: "El progreso cambió en otra pestaña. Actualiza e inténtalo de nuevo." }, { status: 409 })

      const updated = await prisma.diagnosisExtensionSession.findUniqueOrThrow({ where: { id: session.id } })
      return NextResponse.json(publicSession(updated))
    }

    const parsedAnswer = ExtensionAnswerSchema.safeParse(body?.answer)
    if (!parsedAnswer.success) {
      return NextResponse.json({ error: "Respuesta inválida." }, { status: 400 })
    }

    const plan = session.question_plan_json as ExtensionQuestion[]
    const question = plan[session.pregunta_actual]
    if (!question || parsedAnswer.data.questionId !== question.id || !validateExtensionAnswer(question, parsedAnswer.data.value)) {
      return NextResponse.json({ error: "La respuesta no corresponde a la pregunta actual." }, { status: 400 })
    }

    // Una respuesta modificada sustituye su versión anterior. Conservamos el orden
    // del plan congelado para que el resultado nunca lea datos duplicados o vencidos.
    const answersByQuestionId = new Map(
      (session.respuestas_json as unknown as StoredAnswer[]).map((answer) => [answer.questionId, answer]),
    )
    answersByQuestionId.set(parsedAnswer.data.questionId, parsedAnswer.data)
    const answers = plan.flatMap((planQuestion) => {
      const answer = answersByQuestionId.get(planQuestion.id)
      return answer ? [answer] : []
    })
    const nextQuestion = session.pregunta_actual + 1
    const completed = nextQuestion >= session.preguntas_totales
    let result: Awaited<ReturnType<typeof generateExtendedDiagnosis>>["result"] | undefined
    let extensionEvidence: Awaited<ReturnType<typeof generateExtendedDiagnosis>>["evidence"] | undefined

    if (completed) {
      const lead = await prisma.lead.findUnique({
        where: { id: leadId },
        select: { diagnostico_v2: true },
      })
      const generated = await generateExtendedDiagnosis(lead?.diagnostico_v2, answers)
      result = generated.result
      extensionEvidence = generated.evidence
    }

    const previousAnswer = (session.respuestas_json as unknown as StoredAnswer[])
      .find((answer) => answer.questionId === parsedAnswer.data.questionId)
    const answerChanged = Boolean(previousAnswer && JSON.stringify(previousAnswer.value) !== JSON.stringify(parsedAnswer.data.value))

    const persisted = await prisma.$transaction(async (tx) => {
      const update = await tx.diagnosisExtensionSession.updateMany({
        where: { id: session.id, version: expectedVersion },
        data: {
          respuestas_json: answers as unknown as Prisma.InputJsonValue,
          evidencia_json: (extensionEvidence ?? answers.map((item) => ({ id: `extension.${item.questionId}`, source: "questionnaire", reliability: "declared" }))) as unknown as Prisma.InputJsonValue,
          pregunta_actual: nextQuestion,
          last_activity_at: new Date(),
          version: { increment: 1 },
          ...(completed && result ? { estado: "completada", completed_at: new Date(), resultado_extendido: result as Prisma.InputJsonValue, result_version: "fase-2a-v2" } : {}),
        },
      })
      if (update.count !== 1) return false

      await tx.diagnosisExtensionEvent.create({
        data: {
          lead_id: leadId,
          session_id: session.id,
          event_type: answerChanged ? "extension_answer_changed" : "extension_answer_saved",
          question_index: session.pregunta_actual,
          question_id: question.id,
        },
      })
      if (completed) {
        await tx.diagnosisExtensionEvent.create({
          data: { lead_id: leadId, session_id: session.id, event_type: "extension_completed" },
        })
      } else {
        const nextPlanQuestion = plan[nextQuestion]
        await tx.diagnosisExtensionEvent.create({
          data: {
            lead_id: leadId,
            session_id: session.id,
            event_type: "extension_question_viewed",
            question_index: nextQuestion,
            question_id: nextPlanQuestion?.id,
          },
        })
      }
      return true
    })
    if (!persisted) return NextResponse.json({ error: "El progreso cambió en otra pestaña. Actualiza e inténtalo de nuevo." }, { status: 409 })

    const updated = await prisma.diagnosisExtensionSession.findUniqueOrThrow({ where: { id: session.id } })
    return NextResponse.json(publicSession(updated))
  } catch (error) {
    console.error("Error guardando diagnóstico extendido:", error)
    return NextResponse.json({ error: "No pudimos guardar tu respuesta." }, { status: 500 })
  }
}
