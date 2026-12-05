import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { adoptarConsentimientosDelLead } from "@/lib/agentes/consentimiento"
import { claveDeEvento, registrarEventoDominio } from "@/lib/agentes/eventos-dominio"

export async function vincularPromocion(tx: Prisma.TransactionClient, sessionId: string, leadId: string) {
  const contacto = await tx.contactoComercial.findUnique({ where: { wizard_session_id: sessionId } })
  if (!contacto) return
  // Si ya traía ESTE lead no hay nada que ligar, pero sí puede haber permisos
  // huérfanos que adoptar: el wizard los guarda antes de promover la sesión.
  if (contacto.lead_id) {
    if (contacto.lead_id === leadId) await adoptarConsentimientosDelLead(tx, leadId, contacto.id)
    return
  }
  await tx.contactoComercial.update({ where: { id: contacto.id }, data: {
    lead_id: leadId, version: { increment: 1 },
    eventos: { create: { request_id: `promocion:${sessionId}`, tipo: "diagnostico", nota: "Se completó el formulario vinculado. El resultado del diagnóstico puede seguir en preparación.", estado: { lead_id: leadId }, autor_tipo: "sistema" } },
  } })
  await adoptarConsentimientosDelLead(tx, leadId, contacto.id)
}

export async function registrarDiagnostico(leadId: string) {
  await prisma.$transaction(async tx => {
    // El aviso del hito va ANTES del corte por falta de contacto, a propósito.
    // Un lead que llegó por el wizard sin pasar por el panel todavía no tiene
    // ContactoComercial, y si el aviso se escribiera después nunca tendría
    // seguimiento: el hito se perdería para siempre. Así queda pendiente, y en
    // cuanto el dueño corra `agentes:backfill-contactos` el cron del día
    // siguiente lo convierte en tarea.
    await registrarEventoDominio(tx, {
      tipo: "diagnostico.completado",
      clave: claveDeEvento("diagnostico.completado", leadId),
      payload: { lead_id: leadId },
    })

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
      autor_tipo: "sistema",
    } })
  })
}

/**
 * El ContactoComercial de un lead, creándolo si no lo tenía (PR3).
 *
 * Hace falta porque el eje del cliente para el seguimiento es
 * ContactoComercial, y los diagnósticos que llegaron por el wizard sin pasar
 * por el panel no tienen uno: nunca hubo un primer encuentro que registrar.
 *
 * Idempotente: dos llamadas devuelven el mismo contacto, y se puede correr
 * sobre toda la base sin duplicar nada. No sobreescribe nada de lo que ya
 * exista, y no cambia el lead.
 */
export async function asegurarContactoDeLead(leadId: string) {
  return prisma.$transaction(async tx => {
    const existente = await tx.contactoComercial.findUnique({ where: { lead_id: leadId } })
    if (existente) {
      // El contacto ya estaba, pero sus permisos pueden seguir huérfanos.
      await adoptarConsentimientosDelLead(tx, leadId, existente.id)
      return existente
    }

    const lead = await tx.lead.findUnique({ where: { id: leadId } })
    if (!lead) return null

    const contacto = await tx.contactoComercial.create({ data: {
      nombre: lead.nombre,
      negocio: lead.nombre_negocio ?? lead.nombre,
      origen: lead.origen ?? "diagnostico",
      email: lead.email,
      telefono: lead.telefono,
      canal: lead.telefono ? "whatsapp" : "email",
      etapa: "diagnostico_completo",
      siguiente_accion: "Revisar el diagnóstico y definir el siguiente paso",
      siguiente_tipo: "interna",
      siguiente_fecha: new Date(),
      lead_id: leadId,
      eventos: { create: {
        request_id: `contacto_de_lead:${leadId}`,
        tipo: "registro",
        nota: "Contacto creado a partir del diagnóstico, para poder darle seguimiento.",
        estado: { lead_id: leadId },
        autor_tipo: "sistema",
      } },
    } })

    // Un consentimiento guardado por el wizard, o migrado por el relleno,
    // puede existir con lead_id y sin contacto. Se adopta aquí, porque
    // `tieneConsentimiento` busca por contacto: si no, el permiso quedaría
    // huérfano y Lisboa creería que no hay.
    await adoptarConsentimientosDelLead(tx, leadId, contacto.id)

    return contacto
  })
}
