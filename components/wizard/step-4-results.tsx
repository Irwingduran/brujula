"use client"

import { useEffect, useState, useRef } from "react"
import { useRouter } from "next/navigation"
import { motion } from "framer-motion"
import type { DiagnosisResult, ScoreBreakdown, WizardData, AIDiagnosisResult } from "@/lib/types"
import type { DiagnosticoResult } from "@/lib/diagnostico/schemas"
import { CheckCircle } from "@phosphor-icons/react"
import { DiagnosisSummary } from "@/components/diagnosis/diagnosis-summary"
import { DiagnosisV2Renderer, DIAGNOSIS_CTA_MESSAGES } from "@/components/diagnosis/diagnosis-v2-renderer"
import { ResultadoCTAs } from "@/components/diagnosis/resultado-ctas"
import { getCuponActivo, loadOrigen, type Cupon } from "@/lib/origen"

interface Step4Props {
  diagnosis: DiagnosisResult
  score: ScoreBreakdown
  nombre: string
  email: string
  leadId: string | null
  resultToken: string | null
  wizardData: WizardData
  v2Diagnosis?: DiagnosticoResult | null
  v2Loading?: boolean
  v2Progress?: { paso: number; total: number; descripcion: string } | null
  v2Failed?: boolean
  v2Validando?: boolean
}

function getPlanArray(d: DiagnosisResult | AIDiagnosisResult): string[] {
  if ("plan_90_dias" in d && d.plan_90_dias) {
    return [d.plan_90_dias.mes_1, d.plan_90_dias.mes_2, d.plan_90_dias.mes_3]
  }
  return ["", "", ""]
}

function getReadinessLevel(total: number): { label: string; description: string; color: string; bgColor: string; percentage: number } {
  if (total >= 70) return {
    label: "Alto potencial de transformación",
    description: "Tu empresa está en una posición ideal para implementar soluciones digitales con impacto inmediato.",
    color: "text-emerald-700",
    bgColor: "from-emerald-500 to-teal-500",
    percentage: total,
  }
  if (total >= 40) return {
    label: "Buena oportunidad de mejora",
    description: "Hay áreas claras donde la digitalización puede generar resultados significativos para tu negocio.",
    color: "text-amber-700",
    bgColor: "from-amber-500 to-orange-500",
    percentage: total,
  }
  return {
    label: "Base para crecer",
    description: "Tienes espacio para construir una base digital sólida que impulse el crecimiento de tu negocio.",
    color: "text-blue-700",
    bgColor: "from-blue-500 to-indigo-500",
    percentage: total,
  }
}

function AnimatedProgressRing({ percentage, delay }: { percentage: number; delay: number }) {
  const [animated, setAnimated] = useState(false)
  const radius = 54
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (percentage / 100) * circumference

  useEffect(() => {
    const timer = setTimeout(() => setAnimated(true), delay)
    return () => clearTimeout(timer)
  }, [delay])

  return (
    <svg width="140" height="140" viewBox="0 0 120 120" className="transform -rotate-90">
      <circle cx="60" cy="60" r={radius} fill="none" stroke="currentColor" strokeWidth="8" className="text-muted/20" />
      <motion.circle
        cx="60"
        cy="60"
        r={radius}
        fill="none"
        stroke="url(#gradient)"
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={circumference}
        initial={{ strokeDashoffset: circumference }}
        animate={{ strokeDashoffset: animated ? offset : circumference }}
        transition={{ duration: 1.2, ease: "easeOut" }}
      />
      <defs>
        <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="hsl(var(--primary))" />
          <stop offset="100%" stopColor="hsl(var(--accent))" />
        </linearGradient>
      </defs>
    </svg>
  )
}

function AnimatedNumber({ value, suffix }: { value: number; suffix?: string }) {
  const [count, setCount] = useState(0)

  useEffect(() => {
    const duration = 1500
    const steps = 60
    const increment = value / steps
    let current = 0
    const timer = setInterval(() => {
      current += increment
      if (current >= value) {
        setCount(value)
        clearInterval(timer)
      } else {
        setCount(Math.floor(current))
      }
    }, duration / steps)
    return () => clearInterval(timer)
  }, [value])

  return <span>{count}{suffix}</span>
}

export function Step4Results({ diagnosis, score, nombre, email, leadId, resultToken, wizardData, v2Diagnosis, v2Loading, v2Progress, v2Failed, v2Validando }: Step4Props) {
  // El cupón con el que entró (?cupon=) ya viajó a /api/leads; aquí sólo se muestra.
  // Se lee en efecto (localStorage) para no divergir del render del servidor.
  const [cupon, setCupon] = useState<Cupon | null>(null)
  useEffect(() => { setCupon(getCuponActivo(loadOrigen()?.cupon)) }, [])
  const readiness = getReadinessLevel(score.total)
  const [aiDiagnosis, setAiDiagnosis] = useState<AIDiagnosisResult | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const fetchedRef = useRef(false)

  // Use v2 if available, else AI diagnosis, else static
  const hasV2 = !!v2Diagnosis
  const showV1Fallback = !hasV2 && !!v2Failed
  const displayDiagnosis = hasV2 ? null : (aiDiagnosis ?? diagnosis)
  const displayPlan = hasV2 ? [] : getPlanArray(displayDiagnosis!)

  // PLAN-MEJORAS #4/#5 — El resultado sólo vive de forma confiable en
  // /resultado/<token> (lo lee de la BD en cada visita); este paso 4 lo
  // arma en memoria a partir del stream y ese estado no sobrevive un
  // refresh. En cuanto el pipeline v2 termina y queda guardado en el Lead
  // (ver /api/diagnostico/stream), se navega a la URL permanente para que
  // un refresh posterior ya no dependa del wizard. No se hace lo mismo si
  // sólo hay respaldo v1 (showV1Fallback): ese diagnóstico es sólo del
  // cliente y no está en la BD — redirigir mostraría el genérico, peor.
  const router = useRouter()
  const redirectedToResultRef = useRef(false)
  useEffect(() => {
    if (redirectedToResultRef.current || !hasV2 || !resultToken) return
    redirectedToResultRef.current = true
    router.replace(`/resultado/${resultToken}`)
  }, [hasV2, resultToken, router])

  // Only fetch v1 if v2 explicitly failed (never while v2 is in progress)
  useEffect(() => {
    if (hasV2 || fetchedRef.current || (!v2Failed && v2Loading !== false)) return
    fetchedRef.current = true

    setAiLoading(true)
    fetch("/api/ai/diagnosis", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wizardData }),
    })
      .then((res) => res.json())
      .then((data: AIDiagnosisResult) => {
        setAiDiagnosis(data)
      })
      .catch(() => setAiDiagnosis(null))
      .finally(() => setAiLoading(false))
  }, [wizardData, leadId, hasV2, v2Failed, v2Loading])

  return (
    <div className="flex flex-col gap-8">
      {/* Header with celebration */}
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="text-center"
      >
        <motion.div
          className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-linear-to-br from-accent to-accent/70 shadow-xl shadow-accent/30"
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", duration: 0.6, delay: 0.2 }}
        >
          <CheckCircle className="h-10 w-10 text-white" weight="fill" />
        </motion.div>
        <h1 className="mt-6 font-sans text-3xl font-bold text-foreground tracking-tight">
          ¡{nombre}, tu diagnóstico está listo!
        </h1>
        <p className="mt-3 text-lg text-muted-foreground">
          Basado en tus respuestas, esto es lo que encontramos.
        </p>
      </motion.div>

      {/* Diagnosis Summary — v2 or v1 */}
      {hasV2 && v2Validando ? (
        // El diagnóstico existe pero Estocolmo lo está validando desde fuera:
        // no se muestra nada todavía; /resultado/<token> trae la espera.
        <section className="glass-card rounded-2xl overflow-hidden">
          <div className="p-6 sm:p-8 space-y-3">
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-primary animate-pulse" />
              <span className="text-sm font-medium text-primary">Verificando tu negocio desde fuera...</span>
            </div>
            <p className="text-sm text-muted-foreground">
              Estamos contrastando lo que nos contaste con lo que un cliente nuevo encuentra de tu negocio. Un momento...
            </p>
          </div>
        </section>
      ) : hasV2 ? (
        <DiagnosisV2Renderer
          diagnostico={v2Diagnosis!}
          leadId={leadId!}
          email={email}
          segmento={score.segmento}
          cupon={cupon}
          showFeedback
          showCtas={Boolean(leadId) && !v2Loading}
        />
      ) : v2Loading ? (
        <section className="glass-card rounded-2xl overflow-hidden">
          <div className="p-6 sm:p-8 space-y-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="h-2 w-2 rounded-full bg-primary animate-pulse" />
              <span className="text-sm font-medium text-primary">Analizando tu negocio...</span>
            </div>
            {v2Progress && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{v2Progress.descripcion}</span>
                  <span>{v2Progress.paso}/{v2Progress.total}</span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={v2Progress.paso}
                  aria-valuemin={0}
                  aria-valuemax={v2Progress.total}
                  aria-label={v2Progress.descripcion}
                  className="h-1.5 rounded-full bg-muted/50 overflow-hidden"
                >
                  <motion.div
                    className="h-full gradient-primary rounded-full"
                    initial={{ width: 0 }}
                    animate={{ width: `${(v2Progress.paso / v2Progress.total) * 100}%` }}
                    transition={{ duration: 0.5, ease: "easeOut" }}
                  />
                </div>
              </div>
            )}
            {!v2Progress && (
              <p className="text-sm text-muted-foreground">Preparando tu diagnóstico personalizado...</p>
            )}
          </div>
        </section>
      ) : (
        <DiagnosisSummary
          patronNegocio={displayDiagnosis!.patron_negocio || "Revisa las recomendaciones abajo para entender el patrón de tu negocio."}
          riesgoPrincipal={displayDiagnosis!.riesgo_principal || ""}
          cambioClave={displayDiagnosis!.cambio_clave || ""}
          plan={displayPlan}
          isLoading={aiLoading && !displayDiagnosis!.patron_negocio}
        />
      )}

      {/* El CTA aparece sólo después de mostrar un diagnóstico, no durante el análisis. */}
      {leadId && !v2Loading && !hasV2 && (
        <ResultadoCTAs
          leadId={leadId}
          email={email}
          segmento={score.segmento}
          cupon={cupon}
          ctaMessages={DIAGNOSIS_CTA_MESSAGES}
        />
      )}
    </div>
  )
}
