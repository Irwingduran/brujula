import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"

export async function vincularPromocion(tx: Prisma.TransactionClient, sessionId: string, leadId: string) {
  const contacto = await tx.contactoComercial.findUnique({ where: { wizard_session_id: sessionId } })
  if (!contacto || contacto.lead_id) return
  await tx.contactoComercial.update({ where: { id: contacto.id }, data: {
    lead_id: leadId, version: { increment: 1 },
    eventos: { create: { request_id: `promocion:${sessionId}`, tipo: "diagnostico", nota: "Se completó el formulario vinculado. El resultado del diagnóstico puede seguir en preparación.", estado: { lead_id: leadId } } },
  } })
}

export async function registrarDiagnostico(leadId: string) {
  await prisma.$transaction(async tx => {
    const contacto = await tx.contactoComercial.findUnique({ where: { lead_id: leadId } })
    if (!contacto) return
    const request_id = `diagnostico:${leadId}`
    if (await tx.eventoComercial.findUnique({ where: { request_id } })) return
    const requiereRevision = ["contacto_inicial", "diagnostico_pendiente"].includes(contacto.etapa)
    const proximo = requiereRevision ? {
      etapa: "diagnostico_completo", siguiente_tipo: "interna",
      siguiente_accion: "Revisar hallazgos del diagnóstico y definir seguimiento",
      siguiente_fecha: new Date(),
    } : {}
    const changed = await tx.contactoComercial.updateMany({ where: { id: contacto.id, version: contacto.version }, data: {
      version: { increment: 1 }, ...proximo,
    } })
    if (changed.count !== 1) throw new Error("El contacto cambió durante el registro del diagnóstico")
    await tx.eventoComercial.create({ data: {
      contacto_id: contacto.id, request_id, tipo: "diagnostico",
      nota: "Diagnóstico completo disponible. Revisa los hallazgos para decidir la siguiente acción.",
      estado: JSON.parse(JSON.stringify({ lead_id: leadId, ...proximo })),
    } })
  })
}
