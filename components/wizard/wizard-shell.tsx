"use client"

import { useState, useCallback, useEffect, useRef } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { Logo } from "@/components/shared/logo"
import { Step1Business } from "./step-1-business"
import { Step2Situation } from "./step-2-situation"
import { Step3Analysis } from "./step-3-analysis"
import { Step4Results } from "./step-4-results"
import { calculateScore } from "@/lib/scoring"
import { generateDiagnosis } from "@/lib/diagnosis"
import { useWizardDraft, createWizardSession, loadWizardDraft } from "@/lib/wizard/use-wizard-draft"
import { loadOrigen } from "@/lib/origen"
import type { DiagnosticoResult } from "@/lib/diagnostico/schemas"
import type {
  WizardData,
  WizardStep1Data,
  WizardStep2Data,
  WizardStep3Data,
  DiagnosisResult,
  ScoreBreakdown,
} from "@/lib/types"
import { cn } from "@/lib/utils"
import type { PrecargaVisita } from "@/lib/visitas/precarga"
import Link from "next/link"
import { ArrowLeft, Check, Sparkle, Buildings, ChatCircle, ChartBar } from "@phosphor-icons/react"

const STEPS = [
  { label: "Tu negocio", icon: Buildings, description: "Cuéntanos sobre tu negocio" },
  { label: "Tu situación", icon: ChatCircle, description: "Entendemos tus necesidades" },
  { label: "Análisis", icon: Sparkle, description: "Analizamos tu información" },
  { label: "Resultados", icon: ChartBar, description: "Tu diagnóstico personalizado" },
]

const pageVariants = {
  initial: { opacity: 0, x: 20 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -20 },
}

// `as const`: framer-motion 12 exige que `type` sea el literal "tween", no
// `string`; sin esto el objeto no es asignable a `Transition`.
const pageTransition = {
  type: "tween",
  ease: "easeInOut",
  duration: 0.3,
} as const

/**
 * `precarga` viene del servidor cuando el dueño llega desde el enlace de su
 * propia visita por fuera. Es sólo un valor inicial para el paso 1: el
 * borrador guardado siempre gana (ver `Step1Business`), y nada de esto se
 * persiste hasta que el dueño envía el paso.
 */
export function WizardShell({ precarga = null }: { precarga?: PrecargaVisita | null }) {
  // DATA-011 — Reanudar: el estado inicial es SIEMPRE el mismo con el que
  // SSR renderiza (paso 0, sin datos). Antes se leía localStorage como
  // estado inicial perezoso para evitar un efecto extra, pero eso rompe la
  // hidratación: en el servidor `window` no existe y esa lectura da `null`,
  // mientras que en el cliente (un visitante que ya tenía progreso) da un
  // paso y datos reales — React detecta el árbol distinto a mitad de
  // hidratar y lo regenera con un "Hydration failed" (confirmado en
  // producción: React error #418, "Paso 2 de 4" vs "Paso 1 de 4").
  // La restauración real ocurre después del montaje, en el efecto de abajo.
  const [currentStep, setCurrentStep] = useState(0)
  const [wizardData, setWizardData] = useState<WizardData>({ step1: null, step2: null, step3: null })
  const [diagnosis, setDiagnosis] = useState<DiagnosisResult | null>(null)
  const [score, setScore] = useState<ScoreBreakdown | null>(null)
  const [leadId, setLeadId] = useState<string | null>(null)
  const [resultToken, setResultToken] = useState<string | null>(null)
  const [leadSubmitError, setLeadSubmitError] = useState(false)
  // 400 = wizardData no pasó la validación del servidor: los datos no van a
  // cambiar solos, así que "Reintentar" fallaría igual otra vez. Se distingue
  // de un 5xx/red (sí transitorio) para no prometer un reintento que no sirve.
  const [leadSubmitIsValidationError, setLeadSubmitIsValidationError] = useState(false)
  const attemptedResumeSubmitRef = useRef(false)
  const [v2Diagnosis, setV2Diagnosis] = useState<DiagnosticoResult | null>(null)
  const [v2Loading, setV2Loading] = useState(false)
  const [v2Failed, setV2Failed] = useState(false)
  const [v2Validando, setV2Validando] = useState(false)
  const [v2Progress, setV2Progress] = useState<{ paso: number; total: number; descripcion: string } | null>(null)

  // Espejo local + sincronización a WizardSession en servidor. No cambia
  // el flujo de envío final (POST /api/leads sigue siendo el único punto
  // que crea el Lead). Arranca en `false` (aún no sabemos si hay borrador,
  // ver arriba); el efecto de reanudación la corrige con
  // `markServerSessionActive()` si restaura progreso.
  const wizardDraft = useWizardDraft(false)

  // DEC-004/FORM-005: el nombre ya se captura dentro del paso 1, en cuanto
  // el input pierde foco (ver Step1Business/onNombreCapturado) — no hace
  // falta esperar a que se envíe el paso completo para abrir la sesión.
  const handleNombreCapturado = useCallback(() => {
    createWizardSession().then((ok) => {
      if (ok) wizardDraft.markServerSessionActive()
    })
  }, [wizardDraft])

  const handleStep1Complete = useCallback((data: WizardStep1Data) => {
    const updated: WizardData = { step1: data, step2: null, step3: null }
    setWizardData(updated)
    wizardDraft.saveProgress(1, updated)
    // El botón de envío está al final del paso 1; reiniciamos la vista antes
    // de montar el paso 2 para que sus primeras preguntas queden visibles.
    window.scrollTo({ top: 0, behavior: "auto" })
    setCurrentStep(1)
  }, [wizardDraft])

  const handleStep2Complete = useCallback((data: WizardStep2Data) => {
    setWizardData((prev) => {
      const updated = { ...prev, step2: data }
      wizardDraft.saveProgress(2, updated)
      return updated
    })
    setCurrentStep(2)
    window.scrollTo({ top: 0, behavior: "smooth" })
  }, [wizardDraft])

  // BUG-008 — Extraído de handleStep3Complete para poder reintentarlo al
  // reanudar en el paso 4 sin un Lead creado (ver efecto de reanudación
  // más abajo). Ya no falla en silencio: si POST /api/leads no responde
  // ok, se refleja en leadSubmitError para que la UI ofrezca reintentar
  // en vez de dejar una pantalla en blanco sin explicación.
  const submitLeadAndDiagnose = useCallback(async (updatedData: WizardData) => {
    setLeadSubmitError(false)
    setLeadSubmitIsValidationError(false)
    setV2Loading(true)

    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wizardData: updatedData, origen: loadOrigen() }),
      })
      if (!res.ok) {
        if (res.status === 400) setLeadSubmitIsValidationError(true)
        throw new Error(`POST /api/leads respondió ${res.status}`)
      }

      const lead = await res.json()
      setLeadId(lead.id)
      setResultToken(typeof lead.publicResultToken === "string" ? lead.publicResultToken : null)
      // El Lead ya quedó creado y la WizardSession (si existía) fue
      // promovida en /api/leads; el borrador local ya no es necesario.
      wizardDraft.clear()

      // Trigger pipeline v2 via SSE (structured diagnosis with RAG)
      const formData = {
        industria: updatedData.step1!.industria,
        industria_otra: updatedData.step1!.industria_otra,
        tamano_empresa: updatedData.step1!.tamano_empresa,
        dolores_principales: updatedData.step1!.dolores_principales,
        dolor_otro: updatedData.step1!.dolor_otro,
        herramientas_actuales: updatedData.step1!.herramientas_actuales,
        herramienta_otra: updatedData.step1!.herramienta_otra,
        presupuesto: updatedData.step3!.presupuesto,
        urgencia: updatedData.step3!.urgencia,
        respuestas_branch: updatedData.step2!.respuestas_branch,
        respuestas_ia: updatedData.step3?.respuestas_ia,
        respuestas_normalizadas: [
          ...(updatedData.step2!.respuestas_normalizadas ?? []),
          ...(updatedData.step3?.respuestas_normalizadas ?? []),
        ],
        url_sitio: updatedData.step1!.url_sitio,
        website_analysis: updatedData.step1!.website_analysis,
        nombre_negocio: updatedData.step1!.nombre_negocio,
        ciudad: updatedData.step1!.ciudad,
        que_vende: updatedData.step1!.que_vende,
        presencia: updatedData.step1!.presencia,
      }

      try {
        setV2Failed(false)
        const response = await fetch("/api/diagnostico/stream", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ formData, leadId: lead.id }),
        })

        if (!response.ok) throw new Error("Stream failed")

        const reader = response.body?.getReader()
        if (!reader) throw new Error("No reader")

        const decoder = new TextDecoder()
        let buffer = ""

        while (true) {
          const { done, value } = await reader.read()
          if (done) break

          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split("\n")
          buffer = lines.pop() || ""

          for (const line of lines) {
            if (line.startsWith("data: ")) {
              try {
                const event = JSON.parse(line.slice(6))
                if (event.tipo === "progreso") {
                  setV2Progress({ paso: event.paso, total: event.total, descripcion: event.descripcion })
                } else if (event.tipo === "completado") {
                  // Con una validación en curso, el paso 4 no pinta el
                  // resultado: muestra la espera y redirige a /resultado,
                  // donde vive la pantalla de «validando».
                  if (event.validando) setV2Validando(true)
                  setV2Diagnosis({
                    clasificacion: event.clasificacion,
                    websiteContext: event.websiteContext,
                    presencia: event.presencia,
                    evidence: event.evidence ?? [],
                    sintomas: event.sintomas,
                    findings: event.findings ?? [],
                    capabilities: event.capabilities ?? [],
                    recommendations: event.recommendations ?? [],
                    metrics: event.metrics ?? [],
                    acciones: event.acciones,
                    redaccion: event.redaccion,
                  })
                  setV2Loading(false)
                  setV2Progress(null)
                  // Trigger briefing after v2 completes (fire-and-forget)
                  if (lead.id) {
                    fetch("/api/ai/briefing", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ leadId: lead.id }),
                    }).catch(() => {})
                  }
                } else if (event.tipo === "error") {
                  console.warn("[Wizard] Pipeline v2 error:", event.mensaje)
                  setV2Loading(false)
                  setV2Failed(true)
                  setV2Progress(null)
                }
              } catch {}
            }
          }
        }
      } catch (error) {
        console.warn("[Wizard] SSE connection failed:", error)
        setV2Loading(false)
        setV2Failed(true)
        setV2Progress(null)
      }
    } catch (error) {
      console.warn("[Wizard] No se pudo crear el Lead:", error)
      setLeadSubmitError(true)
      setV2Loading(false)
    }
  }, [wizardDraft])

  const handleStep3Complete = useCallback((data: WizardStep3Data) => {
    const updatedData: WizardData = { ...wizardData, step3: data }
    setWizardData(updatedData)
    wizardDraft.saveProgress(3, updatedData)

    setScore(calculateScore(updatedData))
    setDiagnosis(generateDiagnosis(updatedData))
    setCurrentStep(3)
    window.scrollTo({ top: 0, behavior: "smooth" })

    submitLeadAndDiagnose(updatedData)
  }, [wizardData, wizardDraft, submitLeadAndDiagnose])

  // Restaurar el borrador después del montaje (ver nota de hidratación
  // arriba): sólo aquí, nunca como estado inicial, para que el primer
  // render del cliente coincida con el HTML que mandó el servidor.
  //
  // BUG-008 — Reanudar en el paso 4 sin Lead creado: si el draft restaurado
  // ya tenía los tres pasos completos y pasoActual:3 (el intento anterior
  // nunca confirmó éxito, por ejemplo por una recarga a mitad de la
  // petición), se reintenta la creación una sola vez. Corre una sola vez al
  // montar (attemptedResumeSubmitRef), así que no se dispara de nuevo
  // cuando handleStep3Complete avanza currentStep a 3 durante el flujo
  // normal, que ya llama a submitLeadAndDiagnose directamente y duplicaría
  // el envío.
  useEffect(() => {
    if (attemptedResumeSubmitRef.current) return
    attemptedResumeSubmitRef.current = true

    const draft = loadWizardDraft()
    if (!draft) return

    const d = draft.wizardData
    setWizardData(d)
    setCurrentStep(draft.pasoActual)
    if (draft.pasoActual > 0) wizardDraft.markServerSessionActive()

    if (d.step1 && d.step2 && d.step3) {
      // diagnosis/score son funciones puras sobre WizardData: se calculan
      // aquí mismo para no dejar la pantalla en blanco mientras, si aplica,
      // el reintento de abajo recrea el Lead.
      setScore(calculateScore(d))
      setDiagnosis(generateDiagnosis(d))

      if (draft.pasoActual === 3) {
        // Diferido a microtask: submitLeadAndDiagnose actualiza estado en su
        // primera línea, y el linter de reglas de effects marca como riesgo
        // de cascada llamar directo a algo que hace setState en el cuerpo
        // síncrono del efecto. No cambia el comportamiento (sigue corriendo
        // antes del siguiente paint), sólo evita que sea la llamada
        // síncrona inicial.
        Promise.resolve().then(() => submitLeadAndDiagnose(d))
      }
    }
    // Sólo debe evaluarse una vez, al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const retryLeadSubmit = useCallback(() => {
    if (!wizardData.step1 || !wizardData.step2 || !wizardData.step3) return
    submitLeadAndDiagnose(wizardData)
  }, [wizardData, submitLeadAndDiagnose])

  const goBack = useCallback(() => {
    setCurrentStep((s) => Math.max(0, s - 1))
    window.scrollTo({ top: 0, behavior: "smooth" })
  }, [])

  const progressPercent = ((currentStep + 1) / STEPS.length) * 100

  return (
    <div className="min-h-screen gradient-mesh">
      {/* Header Mobile */}
      <header className="sticky top-0 z-50 border-b border-border/50 bg-white/80 backdrop-blur-xl lg:hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <Link
            href="/"
            className="flex items-center gap-2 p-2 -m-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Volver</span>
          </Link>
          <Logo />
          <div className="w-16" />
        </div>
        {/* Mobile Progress Bar */}
        <div className="px-4 pb-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-muted-foreground">
              Paso {currentStep + 1} de {STEPS.length}
            </span>
            <span className="text-xs font-semibold text-primary">
              {Math.round(progressPercent)}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={Math.round(progressPercent)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Paso ${currentStep + 1} de ${STEPS.length}`}
            className="h-2 rounded-full bg-muted/50 overflow-hidden"
          >
            <motion.div
              className="h-full gradient-primary rounded-full"
              initial={{ width: 0 }}
              animate={{ width: `${progressPercent}%` }}
              transition={{ duration: 0.5, ease: "easeOut" }}
            />
          </div>
        </div>
      </header>

      <div className="lg:flex lg:min-h-screen">
        {/* Sidebar Desktop */}
        <aside className="hidden lg:flex lg:w-80 lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 lg:border-r lg:border-border/50 lg:bg-white/70 lg:backdrop-blur-xl">
          {/* Logo */}
          <div className="flex items-center gap-3 px-6 py-5 border-b border-border/50">
            <Link href="/" aria-label="Volver al inicio" className="flex items-center gap-2 p-2 -m-2 text-muted-foreground hover:text-foreground transition-colors">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <Logo />
          </div>

          {/* Steps */}
          <nav className="flex-1 px-4 py-8">
            <div className="space-y-1">
              {STEPS.map((step, i) => {
                const isCompleted = i < currentStep
                const isActive = i === currentStep
                const Icon = step.icon

                return (
                  <motion.div
                    key={step.label}
                    initial={false}
                    aria-current={isActive ? "step" : undefined}
                    animate={{
                      backgroundColor: isActive ? "rgba(var(--primary), 0.08)" : "transparent",
                    }}
                    className={cn(
                      "relative flex items-start gap-4 rounded-xl p-4 transition-colors",
                      isActive && "bg-primary/5"
                    )}
                  >
                    {/* Step Line Connector */}
                    {i < STEPS.length - 1 && (
                      <div className="absolute left-[1.875rem] top-[3.5rem] w-0.5 h-8">
                        <div 
                          className={cn(
                            "w-full h-full rounded-full transition-colors duration-300",
                            isCompleted ? "bg-accent" : "bg-border"
                          )}
                        />
                      </div>
                    )}

                    {/* Step Icon */}
                    <motion.div
                      initial={false}
                      animate={{
                        scale: isActive ? 1.1 : 1,
                        backgroundColor: isCompleted 
                          ? "var(--accent)" 
                          : isActive 
                            ? "var(--primary)" 
                            : "var(--muted)",
                      }}
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-all duration-300",
                        isCompleted 
                          ? "text-accent-foreground" 
                          : isActive 
                            ? "text-primary-foreground shadow-lg shadow-primary/30" 
                            : "text-muted-foreground"
                      )}
                    >
                      {isCompleted ? (
                        <Check className="h-5 w-5" />
                      ) : (
                        <Icon className="h-5 w-5" />
                      )}
                    </motion.div>

                    {/* Step Text */}
                    <div className="flex-1 min-w-0">
                      <p className={cn(
                        "font-semibold transition-colors",
                        isActive ? "text-foreground" : isCompleted ? "text-foreground" : "text-muted-foreground"
                      )}>
                        {step.label}
                      </p>
                      <p className={cn(
                        "text-sm mt-0.5 transition-colors",
                        isActive ? "text-muted-foreground" : "text-muted-foreground/80"
                      )}>
                        {step.description}
                      </p>
                    </div>
                  </motion.div>
                )
              })}
            </div>
          </nav>

          {/* Sidebar Footer */}
          <div className="px-6 py-4 border-t border-border/50">
            <p className="text-xs text-muted-foreground text-center">
              100% gratuito • Sin compromiso
            </p>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 lg:ml-80">
          <div className="mx-auto max-w-2xl px-4 py-8 lg:py-12 lg:px-8">
            <AnimatePresence mode="wait">
              <motion.div
                key={currentStep}
                variants={pageVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                transition={pageTransition}
              >
                {currentStep === 0 && (
                  <Step1Business
                    data={wizardData.step1}
                    precarga={precarga}
                    onComplete={handleStep1Complete}
                    onNombreCapturado={handleNombreCapturado}
                  />
                )}
                {currentStep === 1 && wizardData.step1 && (
                  <Step2Situation
                    step1Data={wizardData.step1}
                    data={wizardData.step2}
                    onComplete={handleStep2Complete}
                    onBack={goBack}
                  />
                )}
                {currentStep === 2 && wizardData.step1 && wizardData.step2 && (
                  <Step3Analysis
                    step1Data={wizardData.step1}
                    step2Data={wizardData.step2}
                    data={wizardData.step3}
                    onComplete={handleStep3Complete}
                    onBack={goBack}
                  />
                )}
                {currentStep === 3 && leadSubmitError && !leadId && (
                  <div className="flex flex-col items-center gap-4 py-20 text-center">
                    <p className="text-lg font-semibold text-foreground">
                      No pudimos guardar tu diagnóstico
                    </p>
                    {leadSubmitIsValidationError ? (
                      <>
                        <p className="max-w-sm text-sm text-muted-foreground">
                          Algo en tus respuestas no tiene el formato esperado — revisa sobre todo tu correo. Tus respuestas siguen aquí.
                        </p>
                        <button
                          type="button"
                          onClick={() => setCurrentStep(0)}
                          className="rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-all hover:opacity-90"
                        >
                          Revisar mis datos
                        </button>
                      </>
                    ) : (
                      <>
                        <p className="max-w-sm text-sm text-muted-foreground">
                          Parece que hubo un problema de conexión. Tus respuestas siguen aquí, sólo hace falta reintentar.
                        </p>
                        <button
                          type="button"
                          onClick={retryLeadSubmit}
                          className="rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-all hover:opacity-90"
                        >
                          Reintentar
                        </button>
                      </>
                    )}
                  </div>
                )}
                {currentStep === 3 && !(leadSubmitError && !leadId) && diagnosis && score && wizardData.step1 && wizardData.step2 && (
                  <Step4Results
                    diagnosis={diagnosis}
                    score={score}
                    nombre={wizardData.step1.nombre}
                    email={wizardData.step2.email}
                    leadId={leadId}
                    resultToken={resultToken}
                    wizardData={wizardData}
                    v2Diagnosis={v2Diagnosis}
                    v2Loading={v2Loading}
                    v2Progress={v2Progress}
                    v2Failed={v2Failed}
                    v2Validando={v2Validando}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>
    </div>
  )
}
