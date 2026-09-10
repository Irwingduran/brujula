import { prisma } from "@/lib/prisma"
import { WebsiteAnalysisSchema } from "@/lib/ai/contracts"
import { ejecutarPipelineDiagnostico } from "@/lib/diagnostico/pipeline"
import { prepararEntradaPipeline } from "@/lib/diagnostico/entrada"
import { FormularioCamposSchema } from "@/lib/diagnostico/schemas"

/**
 * Vuelve a correr el pipeline v2 para un lead ya existente con lo que quedó
 * guardado en su fila (el wizard no se puede repetir). Se usa desde el admin
 * cuando la visita de expo se vinculó después de que el diagnóstico ya se
 * había generado. No reenvía el correo: el admin decide si avisa.
 */
export async function regenerarDiagnostico(leadId: string): Promise<{ ok: true; ms: number } | { ok: false; error: string }> {
  const lead = await prisma.lead.findUnique({ where: { id: leadId } })
  if (!lead) return { ok: false, error: "Lead no encontrado" }

  const website = WebsiteAnalysisSchema.safeParse(lead.website_analisis)
  const urlValida = /^https?:\/\//.test(lead.url_sitio) ? lead.url_sitio : undefined
  const parsed = FormularioCamposSchema.safeParse({
    industria: lead.industria,
    industria_otra: lead.industria_otra ?? undefined,
    tamano_empresa: lead.tamano_empresa,
    dolores_principales: lead.dolores_principales,
    dolor_otro: lead.dolor_otro ?? undefined,
    herramientas_actuales: lead.herramientas_actuales,
    herramienta_otra: lead.herramienta_otra ?? undefined,
    presupuesto: lead.presupuesto,
    urgencia: lead.urgencia,
    respuestas_branch: lead.respuestas_branch ?? {},
    respuestas_ia: lead.respuestas_ia,
    url_sitio: urlValida,
    website_analysis: website.success && Object.keys(website.data).length ? website.data : undefined,
  })
  if (!parsed.success) return { ok: false, error: `Datos del lead incompletos: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}` }

  const { campos, evidence } = await prepararEntradaPipeline(parsed.data, lead.id)
  const inicio = Date.now()
  const resultado = await ejecutarPipelineDiagnostico(campos, undefined, evidence)
  const ms = Date.now() - inicio

  await prisma.lead.update({
    where: { id: lead.id },
    data: {
      diagnostico_v2: resultado as object,
      segmento_diagnostico: resultado.clasificacion.segmento,
      madurez_digital: resultado.clasificacion.madurezDigital,
      perfil_riesgo: resultado.clasificacion.perfilRiesgo,
      sintomas_json: resultado.sintomas as object[],
      acciones_json: resultado.acciones as object[],
      pipeline_version: "v2",
      pipeline_duration_ms: ms,
    },
  })
  return { ok: true, ms }
}
