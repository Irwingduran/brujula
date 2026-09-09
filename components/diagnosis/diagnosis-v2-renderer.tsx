"use client"

import type { ScoreBreakdown } from "@/lib/types"
import type { CompatibleDiagnosticoResult } from "./v2-diagnosis-summary"
import { V2DiagnosisSummary } from "./v2-diagnosis-summary"
import { ServiciosRecomendados } from "./servicios-recomendados"
import { ResultadoCTAs } from "./resultado-ctas"
import type { Cupon } from "@/lib/origen"

export const DIAGNOSIS_CTA_MESSAGES: Record<string, string> = {
  HOT: "Tu negocio tiene oportunidades inmediatas. Un especialista puede ayudarte a priorizarlas.",
  WARM: "Hay puntos claros donde mejorar. Un especialista puede armar un plan contigo.",
  COLD: "Tienes una base sólida. Un especialista puede identificar oportunidades que la IA no alcanza a ver.",
}

type DiagnosisV2RendererProps = {
  diagnostico: CompatibleDiagnosticoResult
  leadId: string
  email: string
  telefono?: string | null
  segmento: ScoreBreakdown["segmento"]
  resultToken?: string | null
  cupon?: Cupon | null
  showFeedback?: boolean
  showServices?: boolean
  showCtas?: boolean
  className?: string
}

/**
 * Presentación compartida del diagnóstico v2 ya resuelto. Los wrappers siguen
 * encargándose de acceso, carga/fallback y layout; aquí sólo vive el contenido
 * y sus acciones opcionales para impedir que wizard y URL pública diverjan.
 */
export function DiagnosisV2Renderer({
  diagnostico,
  leadId,
  email,
  telefono,
  segmento,
  resultToken,
  cupon,
  showFeedback = false,
  showServices = false,
  showCtas = false,
  className = "",
}: DiagnosisV2RendererProps) {
  return (
    <div className={`flex flex-col gap-6 ${className}`.trim()}>
      <V2DiagnosisSummary
        diagnostico={diagnostico}
        leadId={leadId}
        showFeedback={showFeedback}
      />
      {showServices && <ServiciosRecomendados leadId={leadId} />}
      {showCtas && (
        <ResultadoCTAs
          leadId={leadId}
          email={email}
          telefono={telefono}
          segmento={segmento}
          resultToken={resultToken}
          cupon={cupon}
          ctaMessages={DIAGNOSIS_CTA_MESSAGES}
        />
      )}
    </div>
  )
}
