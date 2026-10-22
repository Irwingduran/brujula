import { prisma } from "@/lib/prisma"
import { createPublicResultAccess } from "@/lib/public-result-access"
import { sendDiagnosticoEmail } from "@/lib/email"
import type { DiagnosticoResult } from "@/lib/diagnostico/schemas"

export type DiagnosticoEmailDelivery = "sent" | "not_configured" | "already_sent" | "skipped_stage" | "lead_not_found"

/**
 * Reclamación independiente de la etapa comercial: mover el contacto nunca
 * habilita un segundo envío. Una reclamación fallida se libera para reintentar.
 */
export async function sendDiagnosticoEmailOnce(
  leadId: string,
  diagnostico: DiagnosticoResult,
): Promise<DiagnosticoEmailDelivery> {
  const lead = await prisma.lead.findUnique({
    where: { id: leadId },
    select: { nombre: true, email: true, estado_pipeline: true, diagnostico_email_claimed_at: true },
  })

  if (!lead) return "lead_not_found"
  if (lead.diagnostico_email_claimed_at || lead.estado_pipeline === "email_enviado") return "already_sent"
  if (!["wizard_completado", "llamada_solicitada"].includes(lead.estado_pipeline)) return "skipped_stage"

  const claimedAt = new Date()
  const claim = await prisma.lead.updateMany({
    where: { id: leadId, diagnostico_email_claimed_at: null, estado_pipeline: { in: ["wizard_completado", "llamada_solicitada"] } },
    data: { diagnostico_email_claimed_at: claimedAt },
  })

  if (claim.count !== 1) return "already_sent"

  let entregado = false
  try {
    const publicResultToken = await createPublicResultAccess(leadId)
    const status = await sendDiagnosticoEmail({
      id: leadId,
      nombre: lead.nombre,
      email: lead.email,
      publicResultToken,
      diagnostico,
    })

    if (status === "sent") {
      entregado = true
      await prisma.lead.updateMany({ where: { id: leadId, estado_pipeline: "wizard_completado" }, data: { estado_pipeline: "email_enviado" } })
      return "sent"
    }

    await prisma.lead.updateMany({
      where: { id: leadId, diagnostico_email_claimed_at: claimedAt },
      data: { diagnostico_email_claimed_at: null },
    })
    return "not_configured"
  } catch (error) {
    if (!entregado) await prisma.lead.updateMany({
      where: { id: leadId, diagnostico_email_claimed_at: claimedAt },
      data: { diagnostico_email_claimed_at: null },
    })
    throw error
  }
}
