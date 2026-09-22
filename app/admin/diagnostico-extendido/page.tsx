import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

const labels: Record<string, string> = {
  extension_cta_clicked: "CTA abierto",
  extension_choice_opened: "Selector abierto",
  extension_choice_continue: "Eligió continuar",
  extension_choice_call: "Eligió llamada",
  extension_choice_dismissed: "Ahora no", 
  extension_started: "Sesiones iniciadas",
  extension_resumed: "Sesiones reanudadas",
  extension_answer_saved: "Respuestas guardadas",
  extension_answer_changed: "Respuestas modificadas",
  extension_back: "Retrocesos",
  extension_completed: "Diagnósticos completados",
  extension_call_requested: "Llamadas solicitadas",
  extension_proposal_requested: "Propuestas solicitadas",
}

function formatDuration(milliseconds: number) {
  const minutes = Math.round(milliseconds / 60_000)
  return minutes < 1 ? "< 1 min" : `${minutes} min`
}

export default async function ExtensionAnalyticsPage() {
  const [eventCounts, sessions, changedByQuestion, inactiveSessionCounts] = await Promise.all([
    prisma.diagnosisExtensionEvent.groupBy({
      by: ["event_type"],
      _count: { _all: true },
      orderBy: { _count: { event_type: "desc" } },
    }),
    prisma.diagnosisExtensionSession.findMany({
      select: {
        estado: true,
        started_at: true,
        completed_at: true,
        last_activity_at: true,
        pregunta_actual: true,
        preguntas_totales: true,
      },
    }),
    prisma.diagnosisExtensionEvent.groupBy({
      by: ["question_id"],
      where: { event_type: "extension_answer_changed", question_id: { not: null } },
      _count: { _all: true },
      orderBy: { _count: { question_id: "desc" } },
    }),
    prisma.$queryRaw<{ count: bigint }[]>`
      SELECT COUNT(*)::bigint AS count
      FROM "DiagnosisExtensionSession"
      WHERE "estado" <> 'completada'
        AND "last_activity_at" < CURRENT_TIMESTAMP - INTERVAL '24 hours'
    `,
  ])

  const countFor = (eventType: string) => eventCounts.find((item) => item.event_type === eventType)?._count._all ?? 0
  const completed = sessions.filter((session) => session.estado === "completada" && session.completed_at)
  const inactiveCount = Number(inactiveSessionCounts[0]?.count ?? 0)
  const durations = completed.map((session) => session.completed_at!.getTime() - session.started_at.getTime())
  const averageDuration = durations.length
    ? Math.round(durations.reduce((total, duration) => total + duration, 0) / durations.length)
    : null
  const completionRate = sessions.length ? Math.round((completed.length / sessions.length) * 100) : 0

  const metrics = [
    ["Sesiones iniciadas", countFor("extension_started")],
    ["Completitud", `${completionRate}%`],
    ["Duración promedio", averageDuration === null ? "Sin datos" : formatDuration(averageDuration)],
    ["Abandono inferido", inactiveCount],
    ["Llamadas solicitadas", countFor("extension_call_requested")],
    ["Propuestas solicitadas", countFor("extension_proposal_requested")],
  ]

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6">
        <h1 className="font-sans text-2xl font-bold text-foreground">Diagnóstico extendido</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Embudo privado de QA-006. El abandono es una inferencia: sesión incompleta sin actividad durante 24 horas.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {metrics.map(([label, value]) => (
          <section key={label} className="rounded-xl border border-border bg-card p-5">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="mt-2 text-2xl font-bold text-foreground">{value}</p>
          </section>
        ))}
      </div>

      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="font-semibold text-foreground">Embudo y decisiones</h2>
          <div className="mt-4 divide-y divide-border">
            {eventCounts.filter((item) => item.event_type !== "extension_question_viewed").map((item) => (
              <div key={item.event_type} className="flex items-center justify-between py-3 text-sm">
                <span className="text-muted-foreground">{labels[item.event_type] ?? item.event_type}</span>
                <span className="font-semibold text-foreground">{item._count._all}</span>
              </div>
            ))}
            {!eventCounts.length && <p className="py-6 text-center text-sm text-muted-foreground">Aún no hay eventos registrados.</p>}
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="font-semibold text-foreground">Preguntas que se corrigen</h2>
          <p className="mt-1 text-sm text-muted-foreground">Se registra sólo el identificador de la pregunta, nunca la respuesta.</p>
          <div className="mt-4 divide-y divide-border">
            {changedByQuestion.map((item) => (
              <div key={item.question_id} className="flex items-center justify-between py-3 text-sm">
                <span className="font-medium text-foreground">{item.question_id}</span>
                <span className="text-muted-foreground">{item._count._all} cambios</span>
              </div>
            ))}
            {!changedByQuestion.length && <p className="py-6 text-center text-sm text-muted-foreground">Aún no hay respuestas modificadas.</p>}
          </div>
        </section>
      </div>
    </div>
  )
}
