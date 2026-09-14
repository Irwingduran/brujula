import type { EvidenceItem } from "@/lib/ai/contracts"
import type { FormularioCampos } from "./schemas"
import { buildPresenciaEvidence, PRESENCIA_EVIDENCE_LABELS } from "@/lib/presencia/evidence"
import {
  BRANCH_CONFIGS,
  BUDGET_RANGES,
  COMPANY_SIZES,
  CURRENT_TOOLS,
  INDUSTRIES,
  PAIN_POINTS,
  URGENCY_OPTIONS,
  optionDisplayLabel,
} from "@/lib/constants"

/**
 * Valor interno → texto que eligió la persona. Lo que el dueño ve en
 * "Por qué detectamos esto" tiene que ser lo que él marcó, nunca el código
 * (`compras_urgentes`, `whatsapp, excel`).
 */
const OPTION_LABELS: Record<string, Record<string, string>> = (() => {
  const toMap = (options: readonly { value: string; label: string }[]) =>
    Object.fromEntries(options.map((option) => [option.value, optionDisplayLabel(option)]))
  const labels: Record<string, Record<string, string>> = {
    industria: toMap(INDUSTRIES),
    tamano_empresa: toMap(COMPANY_SIZES),
    dolores_principales: toMap(PAIN_POINTS),
    herramientas_actuales: toMap(CURRENT_TOOLS),
    presupuesto: toMap(BUDGET_RANGES),
    urgencia: toMap(URGENCY_OPTIONS),
  }
  for (const branch of BRANCH_CONFIGS) {
    for (const field of branch.fields) {
      if (field.options) labels[field.id] = { ...(labels[field.id] ?? {}), ...toMap(field.options) }
    }
  }
  return labels
})()

/** Último recurso para un código sin catálogo: "faltantes_ingredientes" → "Faltantes ingredientes". */
function humanizeCode(value: string): string {
  if (!/^[a-z0-9]+(_[a-z0-9]+)+$/i.test(value)) return value
  const text = value.replaceAll("_", " ")
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function labelValue(field: string, value: unknown): string {
  if (Array.isArray(value)) return value.map((item) => labelValue(field, item)).join(", ")
  if (typeof value === "string") return OPTION_LABELS[field]?.[value] ?? humanizeCode(value)
  return formatEvidenceValue(value)
}

/** Texto para mostrar de una evidencia: lo que la persona eligió, en sus palabras. */
export function formatEvidenceDisplay(evidence: EvidenceItem): string {
  const display = evidence.metadata?.display
  if (typeof display === "string" && display.trim()) return display.trim()
  return labelValue(evidence.field, evidence.normalizedValue)
}

function declaredEvidence(
  id: string,
  field: string,
  value: unknown,
  collectedAt: string,
): EvidenceItem {
  return {
    id,
    source: "questionnaire",
    field,
    rawValue: value,
    normalizedValue: value,
    reliability: "declared",
    collectedAt,
  }
}

export function buildDiagnosticEvidence(
  campos: FormularioCampos,
  collectedAt = new Date().toISOString(),
): EvidenceItem[] {
  const evidence: EvidenceItem[] = [
    declaredEvidence("business.industry", "industria", campos.industria, collectedAt),
    declaredEvidence("business.size", "tamano_empresa", campos.tamano_empresa, collectedAt),
    declaredEvidence("business.pain_points", "dolores_principales", campos.dolores_principales, collectedAt),
    declaredEvidence("business.tools", "herramientas_actuales", campos.herramientas_actuales, collectedAt),
    declaredEvidence("business.budget", "presupuesto", campos.presupuesto, collectedAt),
    declaredEvidence("business.urgency", "urgencia", campos.urgencia, collectedAt),
  ]

  if (campos.industria_otra) evidence.push(declaredEvidence("business.industry_other", "industria_otra", campos.industria_otra, collectedAt))
  if (campos.dolor_otro) evidence.push(declaredEvidence("business.pain_other", "dolor_otro", campos.dolor_otro, collectedAt))
  if (campos.herramienta_otra) evidence.push(declaredEvidence("business.tool_other", "herramienta_otra", campos.herramienta_otra, collectedAt))

  const normalizedBranchIds = new Set(
    (campos.respuestas_normalizadas ?? [])
      .filter((answer) => answer.source === "questionnaire")
      .map((answer) => answer.questionId),
  )
  for (const [field, value] of Object.entries(campos.respuestas_branch ?? {})) {
    if (value.trim() && !normalizedBranchIds.has(field)) {
      evidence.push(declaredEvidence(`branch.${field}`, field, value, collectedAt))
    }
  }

  for (const answer of campos.respuestas_normalizadas ?? []) {
    const prefix = answer.source === "questionnaire" ? "branch" : "adaptive"
    evidence.push({
      id: `${prefix}.${answer.questionId}`,
      source: answer.source === "questionnaire" ? "questionnaire" : "adaptive_answer",
      field: answer.questionId,
      rawValue: answer.values,
      normalizedValue: answer.values,
      reliability: "declared",
      collectedAt: answer.collectedAt,
      metadata: { answerMode: answer.answerMode, display: answer.display },
    })
  }

  const website = campos.website_analysis
  if (website && !website.error) {
    const websiteUrl = campos.url_sitio ?? website.url
    if (websiteUrl) evidence.push({
      id: "website.url",
      source: "website",
      field: "url_sitio",
      rawValue: websiteUrl,
      normalizedValue: websiteUrl,
      reliability: "observed",
      collectedAt,
    })
    if (website.descripcion) evidence.push({
      id: "website.description",
      source: "website",
      field: "descripcion",
      rawValue: website.descripcion,
      normalizedValue: website.descripcion,
      reliability: "observed",
      collectedAt,
    })
  }

  evidence.push(...buildPresenciaEvidence(campos.presencia, website, collectedAt))

  return evidence
}

export function formatEvidenceValue(value: unknown): string {
  if (Array.isArray(value)) return value.join(", ")
  if (typeof value === "boolean") return value ? "Sí" : "No"
  if (typeof value === "string" || typeof value === "number") return String(value)
  return "Dato registrado"
}

export function getPublicEvidenceLabel(evidence: EvidenceItem): string {
  // Prefijo en voz de Brújula: el dueño lee "Nos contaste tu giro: Restaurante",
  // no "Industria declarada: restaurante".
  const labels: Record<string, string> = {
    industria: "Nos contaste tu giro",
    tamano_empresa: "Nos contaste cuántos son",
    dolores_principales: "Nos contaste qué te pesa más",
    herramientas_actuales: "Nos contaste con qué trabajas hoy",
    presupuesto: "Nos contaste cuánto puedes invertir",
    urgencia: "Nos contaste qué tan urgente es",
    industria_otra: "Nos contaste tu giro",
    dolor_otro: "Nos contaste qué te pesa más",
    herramienta_otra: "Nos contaste con qué trabajas hoy",
    url_sitio: "Vimos tu sitio",
    descripcion: "Tu sitio dice",
    ...PRESENCIA_EVIDENCE_LABELS,
  }
  if (evidence.source === "adaptive_answer" || evidence.field.startsWith("qa_") || evidence.field.startsWith("adaptive_")) {
    return `Nos contaste: ${formatEvidenceDisplay(evidence)}`
  }
  if (evidence.source === "visita") {
    return `Vimos en la visita: ${formatEvidenceDisplay(evidence)}`
  }
  if (evidence.source === "google_business" || evidence.source === "website") {
    return `${labels[evidence.field] ?? "Vimos desde fuera"}: ${formatEvidenceDisplay(evidence)}`
  }
  return `${labels[evidence.field] ?? "Nos contaste"}: ${formatEvidenceDisplay(evidence)}`
}
