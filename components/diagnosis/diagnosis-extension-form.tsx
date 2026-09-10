"use client"

import { useEffect, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { ArrowLeft, ArrowRight, ChatCircle, Check, CircleNotch, EnvelopeSimple, Lightbulb, Sparkle, Target } from "@phosphor-icons/react"
import { cn } from "@/lib/utils"

type Question = {
  id: string
  label: string
  help?: string
  type: "single" | "multiple" | "text"
  options?: { value: string; label: string }[]
}

type Result = {
  summary: string
  generation: "refined" | "fallback"
  priorities: { rank: number; title: string; reason: string }[]
  priorityChannels: { channel: string; rationale: string }[]
  baselineMetric: { name: string; baselineStatus: "declared" | "por_medir"; collectionCadence: string }
  actions: { priority: number; title: string; description: string }[]
  uncertainties: { description: string; nextData: string }[]
  limitations: string[]
}

type StoredAnswer = { questionId: string; value: string | string[] }

type Session = {
  estado: string
  version: number
  preguntaActual: number
  preguntasTotales: number
  question: Question | null
  respuestas: StoredAnswer[]
  resultado: Result | null
}

const questionVariants = {
  initial: { opacity: 0, x: 20 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -20 },
}

/**
 * Envía por correo el diagnóstico completo (inicial + a fondo). El servidor
 * ya sabe a quién: usa la misma cookie de la sesión de extensión.
 */
function EnviarPorCorreo() {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle")
  const [email, setEmail] = useState("")
  const [error, setError] = useState("")

  async function enviar() {
    setState("sending")
    setError("")
    try {
      const response = await fetch("/api/diagnosis-extension/email", { method: "POST" })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "No pudimos enviar el correo.")
      setEmail(data.email)
      setState("sent")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No pudimos enviar el correo.")
      setState("idle")
    }
  }

  return (
    <section className="glass-card rounded-2xl p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <EnvelopeSimple className="h-5 w-5" weight="fill" />
          </div>
          <div>
            <h2 className="font-sans text-lg font-bold text-foreground">Recibe tu diagnóstico completo por correo</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {state === "sent"
                ? `Listo: lo enviamos a ${email}. Si no lo ves, revisa promociones o spam.`
                : "El diagnóstico inicial y este análisis a fondo, en un solo correo para guardarlo o compartirlo con tu equipo."}
            </p>
            {error && <p className="mt-2 text-sm font-medium text-destructive" aria-live="polite">{error}</p>}
          </div>
        </div>
        <motion.button
          type="button"
          onClick={enviar}
          disabled={state !== "idle"}
          whileHover={{ scale: state === "idle" ? 1.02 : 1 }}
          whileTap={{ scale: state === "idle" ? 0.98 : 1 }}
          className={cn(
            "flex shrink-0 items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-base font-semibold transition-all",
            state === "sent"
              ? "border-2 border-accent bg-accent/10 text-foreground"
              : "bg-primary text-primary-foreground shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30 disabled:cursor-not-allowed disabled:opacity-60",
          )}
        >
          {state === "sending" && <CircleNotch className="h-5 w-5 animate-spin" />}
          {state === "sent" && <Check className="h-5 w-5" weight="bold" />}
          {state === "idle" ? "Enviar a mi correo" : state === "sending" ? "Enviando…" : "Enviado"}
        </motion.button>
      </div>
    </section>
  )
}

function ExtendedResult({ result }: { result: Result }) {
  return (
    <motion.section
      className="space-y-6"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <div className="glass-card rounded-2xl p-6 sm:p-8">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Sparkle className="h-6 w-6" weight="fill" />
        </div>
        <p className="mt-5 text-sm font-semibold text-primary">Diagnóstico extendido completado</p>
        <h1 className="mt-2 font-sans text-3xl font-bold tracking-tight text-foreground">
          Prioridades refinadas para tu operación
        </h1>
        <p className="mt-4 leading-relaxed text-muted-foreground">{result.summary}</p>
        {result.generation === "fallback" && (
          <p className="mt-4 text-sm text-muted-foreground">
            Esta lectura se organizó con las recomendaciones y datos declarados disponibles.
          </p>
        )}
      </div>

      <EnviarPorCorreo />

      <section className="glass-card rounded-2xl p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Target className="h-5 w-5" />
          </div>
          <h2 className="font-sans text-xl font-bold text-foreground">Qué priorizar ahora</h2>
        </div>
        <div className="mt-5 space-y-3">
          {result.priorities.map((item) => (
            <article key={item.rank} className="rounded-xl border-2 border-primary/15 bg-primary/5 p-4">
              <p className="text-xs font-semibold text-primary">Prioridad {item.rank}</p>
              <h3 className="mt-1 font-semibold text-foreground">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.reason}</p>
            </article>
          ))}
        </div>
      </section>

      {result.priorityChannels.length > 0 && (
        <section className="glass-card rounded-2xl p-6">
          <h2 className="font-sans text-xl font-bold text-foreground">Canales a ordenar y medir</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {result.priorityChannels.map((channel) => (
              <article key={channel.channel} className="rounded-xl border-2 border-border bg-white p-4">
                <h3 className="font-semibold text-foreground">{channel.channel}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{channel.rationale}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="glass-card rounded-2xl p-6">
        <h2 className="font-sans text-xl font-bold text-foreground">Primera métrica</h2>
        <div className="mt-4 rounded-xl border-2 border-border bg-white p-4">
          <p className="font-semibold text-foreground">{result.baselineMetric.name}</p>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {result.baselineMetric.baselineStatus === "por_medir"
              ? "Aún no hay línea base: comienza a registrarla."
              : "Dato declarado: conviértelo en un registro consistente."}{" "}
            {result.baselineMetric.collectionCadence}.
          </p>
        </div>
      </section>

      <section className="glass-card rounded-2xl p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Lightbulb className="h-5 w-5" weight="fill" />
          </div>
          <h2 className="font-sans text-xl font-bold text-foreground">Tus 3 siguientes acciones</h2>
        </div>
        <ol className="mt-5 space-y-3">
          {result.actions.map((action) => (
            <li key={action.priority} className="flex gap-4 rounded-xl border-2 border-border bg-white p-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
                {action.priority}
              </span>
              <div>
                <h3 className="font-semibold text-foreground">{action.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{action.description}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="rounded-2xl border-2 border-amber-200 bg-amber-50/70 p-6">
        <h2 className="font-sans text-xl font-bold text-foreground">Lo que aún conviene confirmar</h2>
        <div className="mt-4 space-y-4">
          {result.uncertainties.map((item, index) => (
            <div key={index}>
              <p className="text-sm leading-relaxed text-foreground">{item.description}</p>
              <p className="mt-1 text-sm text-muted-foreground"><strong>Próximo dato:</strong> {item.nextData}</p>
            </div>
          ))}
        </div>
      </section>

      <p className="px-2 text-xs leading-relaxed text-muted-foreground">{result.limitations.join(" ")}</p>
    </motion.section>
  )
}

export function DiagnosisExtensionForm() {
  const [session, setSession] = useState<Session | null>(null)
  const [value, setValue] = useState<string | string[]>("")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  function applySession(data: Session) {
    setSession(data)
    const savedAnswer = data.question
      ? data.respuestas.find((answer) => answer.questionId === data.question?.id)?.value
      : undefined
    setValue(savedAnswer ?? (data.question?.type === "multiple" ? [] : ""))
  }

  useEffect(() => {
    void fetch("/api/diagnosis-extension", { method: "POST" })
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || "No pudimos iniciar el diagnóstico.")
        applySession(data)
      })
      .catch((cause) => setError(cause instanceof Error ? cause.message : "No pudimos iniciar el diagnóstico."))
      .finally(() => setLoading(false))
  }, [])

  async function updateProgress(body: Record<string, unknown>) {
    if (!session) return

    setSaving(true)
    setError("")
    try {
      const response = await fetch("/api/diagnosis-extension", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedVersion: session.version, ...body }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "No pudimos actualizar tu progreso.")
      applySession(data)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No pudimos actualizar tu progreso.")
    } finally {
      setSaving(false)
    }
  }

  async function submit() {
    if (!session?.question || !value || (Array.isArray(value) && value.length === 0)) return
    await updateProgress({ answer: { questionId: session.question.id, value } })
  }

  async function goBack() {
    await updateProgress({ action: "back" })
  }

  if (loading) {
    return (
      <div className="glass-card flex min-h-64 flex-col items-center justify-center rounded-2xl p-8 text-center">
        <CircleNotch className="h-8 w-8 animate-spin text-primary" />
        <p className="mt-4 font-semibold text-foreground">Preparando tu diagnóstico extendido…</p>
      </div>
    )
  }

  if (error && !session) {
    return (
      <div className="rounded-2xl border-2 border-destructive/30 bg-destructive/5 p-6 text-center">
        <p className="font-semibold text-foreground">No pudimos abrir el diagnóstico extendido</p>
        <p className="mt-2 text-sm text-muted-foreground">{error}</p>
      </div>
    )
  }

  if (!session) return null
  if (session.estado === "completada" && session.resultado) return <ExtendedResult result={session.resultado} />

  const question = session.question
  if (!question) return null

  const currentQuestion = session.preguntaActual + 1
  const progress = Math.round((currentQuestion / session.preguntasTotales) * 100)
  const hasValue = Array.isArray(value) ? value.length > 0 : Boolean(value)
  const isFinalQuestion = currentQuestion === session.preguntasTotales
  const inputDescriptionId = `${question.id}-help`
  const errorDescriptionId = `${question.id}-error`

  const toggle = (option: string) => {
    setValue((current) => {
      const selected = Array.isArray(current) ? current : []
      return selected.includes(option)
        ? selected.filter((item) => item !== option)
        : [...selected, option]
    })
  }

  return (
    <section>
      <div className="mb-8 text-center sm:text-left">
        <p className="text-sm font-semibold text-primary">Diagnóstico a fondo</p>
        <h1 className="mt-2 font-sans text-3xl font-bold tracking-tight text-foreground">
          Afinemos el plan para tu negocio
        </h1>
        <p className="mt-2 text-lg text-muted-foreground">
          Responde estas preguntas para incorporar tu contexto operativo.
        </p>
      </div>

      <div className="mb-5 flex items-center justify-between text-sm text-muted-foreground">
        <span>Pregunta {currentQuestion} de {session.preguntasTotales}</span>
        <span className="font-medium text-foreground">{progress}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted/50">
        <motion.div
          className="h-full rounded-full gradient-primary"
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.35, ease: "easeOut" }}
        />
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={question.id}
          className="glass-card mt-6 rounded-2xl p-6 sm:p-8"
          variants={questionVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={{ duration: 0.25, ease: "easeOut" }}
        >
          <fieldset>
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <ChatCircle className="h-5 w-5" weight="fill" />
              </div>
              <div>
                <legend className="text-base font-semibold text-foreground sm:text-lg">{question.label}</legend>
                {question.help && <p id={inputDescriptionId} className="mt-1 text-sm leading-relaxed text-muted-foreground">{question.help}</p>}
              </div>
            </div>

            <div className="mt-6">
              {question.type === "text" ? (
                <input
                  id={question.id}
                  autoComplete="postal-code"
                  inputMode="numeric"
                  maxLength={5}
                  value={typeof value === "string" ? value : ""}
                  onChange={(event) => setValue(event.target.value.replace(/\D/g, ""))}
                  placeholder="00000"
                  aria-describedby={cn(question.help && inputDescriptionId, error && errorDescriptionId)}
                  className="w-full rounded-xl border-2 border-border bg-white px-4 py-3.5 text-base text-foreground transition-all placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10"
                />
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {question.options?.map((option) => {
                    const selected = question.type === "multiple"
                      ? Array.isArray(value) && value.includes(option.value)
                      : value === option.value
                    const inputId = `${question.id}-${option.value}`

                    return (
                      <motion.label
                        key={option.value}
                        htmlFor={inputId}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        className={cn(
                          "flex cursor-pointer items-center gap-3 rounded-xl border-2 px-4 py-3.5 text-left text-sm font-semibold transition-all duration-200",
                          selected
                            ? "border-primary bg-primary text-primary-foreground shadow-lg shadow-primary/25"
                            : "border-border bg-white text-foreground hover:border-primary/50 hover:shadow-md",
                        )}
                      >
                        <input
                          id={inputId}
                          type={question.type === "multiple" ? "checkbox" : "radio"}
                          name={question.id}
                          checked={selected}
                          onChange={() => question.type === "multiple" ? toggle(option.value) : setValue(option.value)}
                          className="sr-only"
                        />
                        {question.type === "multiple" && (
                          <span className={cn(
                            "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2",
                            selected ? "border-primary-foreground bg-primary-foreground text-primary" : "border-border bg-white",
                          )}>
                            {selected && <Check className="h-3.5 w-3.5" weight="bold" />}
                          </span>
                        )}
                        <span>{option.label}</span>
                      </motion.label>
                    )
                  })}
                </div>
              )}
            </div>
          </fieldset>

          {error && <p id={errorDescriptionId} className="mt-4 text-sm font-medium text-destructive" aria-live="polite">{error}</p>}

          <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
            {session.preguntaActual > 0 && (
              <motion.button
                type="button"
                onClick={goBack}
                disabled={saving}
                whileHover={{ scale: saving ? 1 : 1.02 }}
                whileTap={{ scale: saving ? 1 : 0.98 }}
                className="group flex items-center justify-center gap-2 rounded-xl border-2 border-border bg-white px-6 py-4 text-base font-semibold text-foreground transition-all hover:border-primary/50 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
              >
                <ArrowLeft className="h-5 w-5 transition-transform group-hover:-translate-x-1" />
                Atrás
              </motion.button>
            )}
            <motion.button
              type="button"
              onClick={submit}
              disabled={saving || !hasValue}
              whileHover={{ scale: saving || !hasValue ? 1 : 1.02 }}
              whileTap={{ scale: saving || !hasValue ? 1 : 0.98 }}
              className="group flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-8 py-4 text-base font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:shadow-xl hover:shadow-primary/30 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? (
                <>
                  <CircleNotch className="h-5 w-5 animate-spin" />
                  {isFinalQuestion ? "Generando tu análisis…" : "Guardando…"}
                </>
              ) : (
                <>
                  {isFinalQuestion ? "Ver mi diagnóstico extendido" : "Continuar"}
                  <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
                </>
              )}
            </motion.button>
          </div>
          <p className="mt-4 text-center text-xs leading-relaxed text-muted-foreground" aria-live="polite">
            Tu progreso se guarda automáticamente y podrás retomarlo durante 30 días.
          </p>
        </motion.div>
      </AnimatePresence>
    </section>
  )
}
