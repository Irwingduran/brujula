"use client"

import { useState } from "react"
import { motion } from "framer-motion"
import { getBranchesForPains } from "@/lib/branching"
import { BUDGET_RANGES, URGENCY_OPTIONS } from "@/lib/constants"
import { MAX_BRANCH_QUESTIONS } from "@/lib/wizard/question-budget"
import type { NormalizedAnswer } from "@/lib/ai/contracts"
import type { WizardStep1Data, WizardStep2Data, BudgetRange, Urgency } from "@/lib/types"
import { cn } from "@/lib/utils"
import { StepNavTop, scrollToFirstError } from "./step-nav-top"
import { CaretDown, CurrencyDollar, Clock, Envelope, ArrowLeft, ArrowRight, Shield } from "@phosphor-icons/react"

interface Step2Props {
  step1Data: WizardStep1Data
  data: WizardStep2Data | null
  onComplete: (data: WizardStep2Data) => void
  onBack: () => void
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 },
  },
}

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
}

// La validación aquí sólo necesita atrapar lo que el servidor (zod .email(),
// más estricto) rechazaría igual: sin esto un correo como "juan@gmail" pasa
// el "incluye @" de aquí, el usuario termina las 3 rondas de preguntas del
// paso 3, y POST /api/leads falla con 400 al final — perdiendo su progreso
// sin saber que fue el correo.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function Step2Situation({ step1Data, data, onComplete, onBack }: Step2Props) {
  const branches = getBranchesForPains(
    step1Data.dolores_principales,
    step1Data.industria,
    MAX_BRANCH_QUESTIONS,
  )

  const [branchAnswers, setBranchAnswers] = useState<Record<string, string>>(
    data?.respuestas_branch ?? {}
  )
  const [branchSelections, setBranchSelections] = useState<Record<string, string[]>>(() => {
    const selections: Record<string, string[]> = {}
    for (const answer of data?.respuestas_normalizadas ?? []) {
      if (answer.source === "questionnaire" && answer.answerMode === "multiple" && Array.isArray(answer.values)) {
        selections[answer.questionId] = answer.values
      }
    }
    return selections
  })
  const [presupuesto, setPresupuesto] = useState<BudgetRange | "">(data?.presupuesto ?? "")
  const [urgencia, setUrgencia] = useState<Urgency | "">(data?.urgencia ?? "")
  const [email, setEmail] = useState(data?.email ?? "")
  const [errors, setErrors] = useState<Record<string, string>>({})

  function updateBranch(fieldId: string, value: string) {
    setBranchAnswers((prev) => ({ ...prev, [fieldId]: value }))
  }

  function toggleBranchSelection(fieldId: string, value: string, exclusiveOptions: string[] = []) {
    const current = branchSelections[fieldId] ?? []
    const isExclusive = exclusiveOptions.includes(value)
    const next = isExclusive
      ? (current.includes(value) ? [] : [value])
      : current.includes(value)
        ? current.filter((selected) => selected !== value)
        : [...current.filter((selected) => !exclusiveOptions.includes(selected)), value]

    setBranchSelections((prev) => ({ ...prev, [fieldId]: next }))
    setBranchAnswers((prev) => {
      const updated = { ...prev }
      if (next.length) updated[fieldId] = next.join(", ")
      else delete updated[fieldId]
      return updated
    })
  }

  function buildBranchNormalizedAnswers(): NormalizedAnswer[] {
    const collectedAt = new Date().toISOString()
    const multipleAnswers = branches.flatMap((branch) => branch.fields)
      .filter((field) => field.type === "multiselect")
      .flatMap((field) => {
        const values = branchSelections[field.id] ?? []
        if (!values.length) return []

        const answers: NormalizedAnswer[] = [{
          questionId: field.id,
          values,
          source: "questionnaire",
          answerMode: "multiple",
          collectedAt,
        }]
        const otherText = branchAnswers[`${field.id}_otro`]?.trim()
        if (values.includes("otro") && otherText) {
          answers.push({
            questionId: `${field.id}_otro`,
            values: otherText,
            source: "questionnaire",
            answerMode: "text",
            collectedAt,
          })
        }
        return answers
      })

    return multipleAnswers
  }

  function validate(): boolean {
    const e: Record<string, string> = {}
    if (!presupuesto) e.presupuesto = "Selecciona un rango de presupuesto"
    if (!urgencia) e.urgencia = "Selecciona tu nivel de urgencia"
    if (!EMAIL_RE.test(email.trim())) e.email = "Ingresa un email válido (ej: nombre@correo.com)"
    setErrors(e)
    return Object.keys(e).length === 0
  }

  function handleSubmit() {
    if (!validate()) {
      scrollToFirstError()
      return
    }
    onComplete({
      respuestas_branch: branchAnswers,
      respuestas_normalizadas: buildBranchNormalizedAnswers(),
      presupuesto: presupuesto as BudgetRange,
      urgencia: urgencia as Urgency,
      email: email.trim(),
    })
  }

  return (
    <motion.div 
      className="flex flex-col gap-10"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      <motion.div variants={itemVariants}>
        <StepNavTop onBack={onBack} onNext={handleSubmit} />
      </motion.div>

      {/* Header */}
      <motion.div variants={itemVariants} className="text-center lg:text-left">
        <h1 className="font-sans text-3xl font-bold text-foreground tracking-tight">
          Profundicemos un poco más
        </h1>
        <p className="mt-2 text-lg text-muted-foreground">
          Estas preguntas nos ayudan a generar un diagnóstico más preciso.
        </p>
      </motion.div>

      {/* Dynamic branch questions */}
      {branches.map((branch, index) => (
        <motion.div
          key={branch.pain ?? `industry-${branch.title}`}
          variants={itemVariants}
          className="glass-card rounded-2xl p-6"
        >
          <div className="flex items-center gap-3 mb-5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/10 text-accent text-sm font-bold">
              {index + 1}
            </div>
            <h3 className="text-base font-semibold text-foreground">
              {branch.title}
            </h3>
          </div>
          <div className="flex flex-col gap-5">
            {branch.fields.map((field) => (
              <div key={field.id}>
                <label htmlFor={field.id} className="mb-2 block text-sm font-medium text-foreground">
                  {field.label}
                </label>
                {field.type === "select" ? (
                  <div>
                    <div className="relative">
                      <select
                        id={field.id}
                        value={branchAnswers[field.id] ?? ""}
                        onChange={(e) => updateBranch(field.id, e.target.value)}
                        className="w-full appearance-none rounded-xl border-2 border-border bg-white px-4 py-3 text-base text-foreground transition-all focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10"
                      >
                        <option value="">Selecciona una opción</option>
                        {field.options?.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                      <CaretDown className="absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                    </div>
                    {branchAnswers[field.id] === "otro" && (
                      <motion.input
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        type="text"
                        value={branchAnswers[`${field.id}_otro`] ?? ""}
                        onChange={(e) => updateBranch(`${field.id}_otro`, e.target.value)}
                        placeholder="Especifica tu respuesta..."
                        aria-label="Especifica tu respuesta"
                        maxLength={300}
                        className="mt-3 w-full rounded-xl border-2 border-border bg-white px-4 py-3 text-base text-foreground transition-all focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10"
                      />
                    )}
                    {branchAnswers[field.id] === "otro" && (
                      <p className={cn(
                        "mt-1 text-right text-xs",
                        (branchAnswers[`${field.id}_otro`]?.length ?? 0) >= 300 ? "text-destructive font-medium" : "text-muted-foreground"
                      )}>
                        {branchAnswers[`${field.id}_otro`]?.length ?? 0}/300
                      </p>
                    )}
                  </div>
                ) : field.type === "multiselect" ? (
                  <div>
                    <p className="mb-2 text-xs text-muted-foreground">Puedes seleccionar todas las opciones que apliquen.</p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {field.options?.map((option) => {
                        const selected = (branchSelections[field.id] ?? []).includes(option.value)
                        return (
                          <button
                            key={option.value}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => toggleBranchSelection(field.id, option.value, field.exclusiveOptions)}
                            className={cn(
                              "rounded-xl border-2 px-4 py-3 text-left text-sm font-medium transition-all",
                              selected
                                ? "border-primary bg-primary text-primary-foreground shadow-lg shadow-primary/25"
                                : "border-border bg-white text-foreground hover:border-primary/50"
                            )}
                          >
                            {option.label}
                          </button>
                        )
                      })}
                    </div>
                    {(branchSelections[field.id] ?? []).includes("otro") && (
                      <motion.input
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        type="text"
                        value={branchAnswers[`${field.id}_otro`] ?? ""}
                        onChange={(e) => updateBranch(`${field.id}_otro`, e.target.value)}
                        placeholder="Especifica tu respuesta..."
                        aria-label="Especifica tu respuesta"
                        maxLength={300}
                        className="mt-3 w-full rounded-xl border-2 border-border bg-white px-4 py-3 text-base text-foreground transition-all focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10"
                      />
                    )}
                    {(branchSelections[field.id] ?? []).includes("otro") && (
                      <p className={cn(
                        "mt-1 text-right text-xs",
                        (branchAnswers[`${field.id}_otro`]?.length ?? 0) >= 300 ? "text-destructive font-medium" : "text-muted-foreground"
                      )}>
                        {branchAnswers[`${field.id}_otro`]?.length ?? 0}/300
                      </p>
                    )}
                  </div>
                ) : field.type === "textarea" ? (
                  <textarea
                    id={field.id}
                    rows={3}
                    value={branchAnswers[field.id] ?? ""}
                    onChange={(e) => updateBranch(field.id, e.target.value)}
                    placeholder={field.placeholder}
                    className="w-full rounded-xl border-2 border-border bg-white px-4 py-3 text-base text-foreground transition-all focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10 resize-none"
                  />
                ) : (
                  <input
                    id={field.id}
                    type="text"
                    value={branchAnswers[field.id] ?? ""}
                    onChange={(e) => updateBranch(field.id, e.target.value)}
                    placeholder={field.placeholder}
                    className="w-full rounded-xl border-2 border-border bg-white px-4 py-3 text-base text-foreground transition-all focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10"
                  />
                )}
              </div>
            ))}
          </div>
        </motion.div>
      ))}

      {/* Budget */}
      <motion.fieldset variants={itemVariants} className="glass-card rounded-2xl p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <CurrencyDollar className="h-5 w-5" />
          </div>
          <legend className="text-base font-semibold text-foreground">
            ¿Cuál es tu presupuesto mensual estimado?
          </legend>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {BUDGET_RANGES.map((b) => (
            <motion.button
              key={b.value}
              type="button"
              aria-pressed={presupuesto === b.value}
              onClick={() => setPresupuesto(b.value)}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className={cn(
                "rounded-xl border-2 px-4 py-3.5 text-left text-sm font-semibold transition-all duration-200",
                presupuesto === b.value
                  ? "border-primary bg-primary text-primary-foreground shadow-lg shadow-primary/25"
                  : "border-border bg-white text-foreground hover:border-primary/50 hover:shadow-md"
              )}
            >
              {b.label}
            </motion.button>
          ))}
        </div>
        {errors.presupuesto && <p className="mt-2 text-sm text-destructive font-medium">{errors.presupuesto}</p>}
      </motion.fieldset>

      {/* Urgency */}
      <motion.fieldset variants={itemVariants} className="glass-card rounded-2xl p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Clock className="h-5 w-5" />
          </div>
          <legend className="text-base font-semibold text-foreground">
            ¿Qué tan urgente es para ti resolver esto?
          </legend>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {URGENCY_OPTIONS.map((u) => (
            <motion.button
              key={u.value}
              type="button"
              aria-pressed={urgencia === u.value}
              onClick={() => setUrgencia(u.value)}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className={cn(
                "rounded-xl border-2 px-4 py-3 text-sm font-semibold transition-all duration-200",
                urgencia === u.value
                  ? "border-primary bg-primary text-primary-foreground shadow-lg shadow-primary/25"
                  : "border-border bg-white text-foreground hover:border-primary/50 hover:shadow-md"
              )}
            >
              {u.label}
            </motion.button>
          ))}
        </div>
        {errors.urgencia && <p className="mt-2 text-sm text-destructive font-medium">{errors.urgencia}</p>}
      </motion.fieldset>

      {/* Email — DEC-004: a la mitad del formulario, con propósito explícito de entrega */}
      <motion.div variants={itemVariants} className="glass-card rounded-2xl p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent">
            <Envelope className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-foreground">
              ¿A dónde te enviamos tu diagnóstico?
            </h3>
            <p className="text-sm text-muted-foreground">Lo recibirás en cuanto esté listo</p>
          </div>
        </div>
        <div>
          <label htmlFor="email" className="mb-2 flex items-center gap-2 text-sm font-medium text-foreground">
            <Envelope className="h-4 w-4 text-muted-foreground" />
            Email
          </label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="tu@empresa.com"
            className="w-full rounded-xl border-2 border-border bg-white px-4 py-3 text-base text-foreground transition-all focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10"
          />
          {errors.email && <p className="mt-1 text-sm text-destructive font-medium">{errors.email}</p>}
        </div>
      </motion.div>

      {/* Privacy notice */}
      <motion.div variants={itemVariants} className="flex items-start gap-3 px-2">
        <Shield className="h-5 w-5 text-accent shrink-0 mt-0.5" />
        <p className="text-sm text-muted-foreground">
          Tus datos están protegidos y solo se usarán para enviarte tu diagnóstico personalizado.
        </p>
      </motion.div>

      {/* Actions */}
      <motion.div variants={itemVariants} className="flex flex-col gap-3 sm:flex-row sm:justify-between">
        <motion.button
          type="button"
          onClick={onBack}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          className="group flex items-center justify-center gap-2 rounded-xl border-2 border-border bg-white px-6 py-3.5 text-sm font-semibold text-foreground transition-all hover:border-primary/50 hover:shadow-md"
        >
          <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
          Atrás
        </motion.button>
        <motion.button
          type="button"
          onClick={handleSubmit}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          className="group flex items-center justify-center gap-2 rounded-xl bg-primary px-8 py-3.5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:shadow-xl hover:shadow-primary/30"
        >
          Continuar
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
        </motion.button>
      </motion.div>
    </motion.div>
  )
}
