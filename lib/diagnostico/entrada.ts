import { prisma } from "@/lib/prisma"
import { EvidenceItemSchema, type EvidenceItem } from "@/lib/ai/contracts"
import { buildDiagnosticEvidence } from "@/lib/diagnostico/evidence"
import type { FormularioCampos } from "@/lib/diagnostico/schemas"
import { buildVisitaEvidence } from "@/lib/presencia/visita"
import { visitaComoInput } from "@/lib/visitas/importar"

/**
 * Completa lo que el cliente manda al pipeline con lo que sólo el servidor
 * sabe del lead: la evidencia guardada al crearlo y, si Brújula ya visitó el
 * negocio (VisitaExterna vinculada), esa revisión hecha a mano. Lo comparten
 * /api/diagnostico, /api/diagnostico/stream y la regeneración desde el admin.
 */
export async function prepararEntradaPipeline(
  campos: FormularioCampos,
  leadId?: string | null,
): Promise<{ campos: FormularioCampos; evidence: EvidenceItem[] }> {
  let evidence = buildDiagnosticEvidence(campos)
  if (!leadId) return { campos, evidence }

  const lead = await prisma.lead.findUnique({
    where: { id: leadId },
    select: { evidencia_json: true },
  })
  const storedEvidence = EvidenceItemSchema.array().safeParse(lead?.evidencia_json)
  if (storedEvidence.success && storedEvidence.data.length > 0) {
    evidence = storedEvidence.data
  }

  // Consulta aparte y tolerante: si falla (p. ej. migración pendiente), el
  // diagnóstico sale igual, sólo sin la visita.
  let visitaDb = null
  try {
    visitaDb = await prisma.visitaExterna.findUnique({ where: { lead_id: leadId } })
  } catch (error) {
    console.error("No se pudo consultar la visita externa del lead:", error)
  }
  if (!visitaDb) return { campos, evidence }

  const visita = visitaComoInput(visitaDb)
  const ids = new Set(evidence.map((item) => item.id))
  return {
    campos: { ...campos, visita },
    evidence: [...evidence, ...buildVisitaEvidence(visita).filter((item) => !ids.has(item.id))],
  }
}
