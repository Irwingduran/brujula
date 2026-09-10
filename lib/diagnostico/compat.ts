import { z } from "zod"
import {
  AccionesOutputSchema,
  ClasificacionSchema,
  ConfidenceSchema,
  DiagnosticFindingSchema,
  PresenciaResumenSchema,
  PublicEvidenceSchema,
  PublicRecommendationSchema,
  RedaccionSchema,
  RequiredCapabilitySchema,
  SintomaSchema,
  SuccessMetricSchema,
  WebsiteContextSchema,
} from "./schemas"

/**
 * Schema tolerante para MOSTRAR un `diagnostico_v2` ya persistido.
 *
 * `DiagnosticoFinalSchema` describe lo que el pipeline produce hoy, pero la
 * columna guarda registros de varias épocas: `evidence`/`findings` llegaron el
 * 2026-07-21, `capabilities`/`recommendations`/`metrics` el 2026-07-23 y
 * `websiteContext` el 2026-07-31. Aquí sólo se relaja la presencia de esos
 * campos; la forma de cada ítem no ha cambiado desde que nació, así que se
 * reutilizan los schemas estrictos.
 */
export const DiagnosticoDisplaySchema = z.object({
  clasificacion: ClasificacionSchema,
  websiteContext: WebsiteContextSchema.optional(),
  presencia: PresenciaResumenSchema.optional(),
  evidence: z.array(PublicEvidenceSchema).default([]),
  sintomas: z.array(
    SintomaSchema.extend({
      evidenceIds: z.array(z.string().min(1)).default([]),
      confidence: ConfidenceSchema.optional(),
    })
  ),
  findings: z.array(DiagnosticFindingSchema).default([]),
  capabilities: z.array(RequiredCapabilitySchema).default([]),
  recommendations: z.array(PublicRecommendationSchema).default([]),
  metrics: z.array(SuccessMetricSchema).default([]),
  acciones: AccionesOutputSchema,
  redaccion: RedaccionSchema,
})

export type DiagnosticoDisplay = z.infer<typeof DiagnosticoDisplaySchema>

/**
 * Normaliza un `diagnostico_v2` crudo de la base de datos para el renderer.
 * Devuelve `null` si ni siquiera cumple la forma base; el caller decide el
 * fallback en vez de dejar que un `undefined.length` tire la página.
 */
export function parseDiagnosticoForDisplay(raw: unknown, leadId?: string): DiagnosticoDisplay | null {
  const parsed = DiagnosticoDisplaySchema.safeParse(raw)
  if (parsed.success) return parsed.data

  console.error("Diagnóstico v2 no renderizable:", {
    leadId,
    issues: parsed.error.issues.map((issue) => issue.path.join(".")),
  })
  return null
}
