import { createHash } from "node:crypto"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { adoptarConsentimientosDelLead } from "@/lib/agentes/consentimiento"
import type { ContactoInput } from "./contracts"

export class CommercialError extends Error {
  constructor(message: string, public status = 409, public code?: string) { super(message) }
}

export const detalle = {
  eventos: { orderBy: { created_at: "desc" as const } },
  lead: { select: { id: true, nombre: true, diagnostico_v2: true, diagnostico_ia: true, llamada_solicitada_at: true } },
  wizard_session: { select: { id: true, paso_actual: true, updated_at: true, purge_at: true, lead_id: true } },
} satisfies Prisma.ContactoComercialInclude

// Estado e historial se escriben juntos; versión evita sobrescribir otra edición.
export async function guardarContacto(input: ContactoInput, id?: string) {
  return prisma.$transaction(async tx => {
    const inputHash = createHash("sha256").update(JSON.stringify(input)).digest("hex")
    const previo = await tx.eventoComercial.findUnique({ where: { request_id: input.request_id } })
    if (previo) {
      if ((previo.estado as Prisma.JsonObject)?.input_hash !== inputHash) throw new CommercialError("La solicitud ya se guardó con otros datos. Recarga el contacto antes de continuar.")
      if (id && previo.contacto_id !== id) throw new CommercialError("La clave de reintento pertenece a otro contacto")
      return tx.contactoComercial.findUniqueOrThrow({ where: { id: previo.contacto_id }, include: detalle })
    }
    const actual = id ? await tx.contactoComercial.findUnique({ where: { id } }) : null
    if (id && !actual) throw new CommercialError("Contacto no encontrado", 404)
    if (actual && actual.version !== input.version) throw new CommercialError("Otro cambio se guardó antes. Recarga el contacto para continuar.")
    if (actual && (actual.lead_id && actual.lead_id !== input.lead_id || actual.wizard_session_id && actual.wizard_session_id !== input.wizard_session_id)) {
      throw new CommercialError("No se puede sustituir un diagnóstico ya vinculado")
    }
    if (actual && ["respuesta", "accion_completada"].includes(input.tipo) && input.siguiente_accion === actual.siguiente_accion && input.siguiente_tipo === actual.siguiente_tipo && input.siguiente_fecha === actual.siguiente_fecha?.toISOString()) {
      throw new CommercialError("Revisa la siguiente acción y su fecha después de una respuesta o acción completada", 400)
    }
    let leadId = input.lead_id || null
    if (input.wizard_session_id) {
      const session = await tx.wizardSession.findUnique({ where: { id: input.wizard_session_id } })
      if (!session || (!session.lead_id && session.purge_at < new Date())) throw new CommercialError("El borrador ya no está disponible", 400)
      if (leadId && session.lead_id !== leadId) throw new CommercialError("El borrador y el resultado no corresponden", 400)
      leadId = session.lead_id || leadId
    }
    const lead = leadId ? await tx.lead.findUnique({ where: { id: leadId }, select: { id: true, diagnostico_v2: true, diagnostico_ia: true } }) : null
    if (leadId && !lead) throw new CommercialError("Diagnóstico no encontrado", 400)
    if (input.etapa === "diagnostico_completo" && !lead?.diagnostico_v2 && !lead?.diagnostico_ia) throw new CommercialError("Vincula un diagnóstico con resultado antes de marcarlo completo", 400)
    const { request_id, nota, tipo, version, confirmar_duplicado, ...fields } = input
    const data = {
      ...fields,
      lead_id: leadId,
      wizard_session_id: input.wizard_session_id || null,
      siguiente_fecha: input.siguiente_fecha ? new Date(input.siguiente_fecha) : null,
      llamada_confirmada_at: input.llamada_confirmada_at ? new Date(input.llamada_confirmada_at) : null,
    }
    let contactoId = id
    if (id) {
      const changed = await tx.contactoComercial.updateMany({ where: { id, version }, data: { ...data, version: { increment: 1 } } })
      if (changed.count !== 1) throw new CommercialError("Otro cambio se guardó antes. Recarga el contacto para continuar.")
    } else {
      // Aviso de duplicado; nunca unir personas por correo o teléfono sin revisión.
      // Dos personas pueden compartir el teléfono o el correo del negocio: el admin decide.
      const condiciones: Prisma.ContactoComercialWhereInput[] = [{ nombre: { equals: data.nombre, mode: "insensitive" }, negocio: { equals: data.negocio, mode: "insensitive" } }]
      if (data.email) condiciones.push({ email: data.email })
      if (data.telefono) condiciones.push({ telefono: data.telefono })
      const parecido = confirmar_duplicado ? null : await tx.contactoComercial.findFirst({ where: { OR: condiciones }, select: { nombre: true, negocio: true } })
      if (parecido) throw new CommercialError(`Ya existe un contacto parecido: ${parecido.nombre} (${parecido.negocio}). Búscalo antes de registrar otro; si es otra persona, confirma que quieres registrarla.`, 409, "posible_duplicado")
      contactoId = (await tx.contactoComercial.create({ data })).id
    }
    // Tercer camino que liga un contacto con su lead: si el lead ya tenía
    // permisos guardados sin contacto (los del wizard), se adoptan aquí.
    if (leadId) await adoptarConsentimientosDelLead(tx, leadId, contactoId!)
    await tx.eventoComercial.create({ data: { contacto_id: contactoId!, request_id, nota, tipo: id ? tipo : "registro", estado: JSON.parse(JSON.stringify({ ...data, input_hash: inputHash })) } })
    // Sólo la confirmación explícita del admin puede escribir la fecha verificada.
    if (leadId && (data.llamada_confirmada_at || actual?.llamada_confirmada_at) && actual?.llamada_confirmada_at?.toISOString() !== input.llamada_confirmada_at) {
      await tx.lead.update({ where: { id: leadId }, data: {
        llamada_confirmada_at: data.llamada_confirmada_at,
        ...(data.llamada_confirmada_at ? { llamada_agendada_at: data.llamada_confirmada_at, estado_pipeline: "llamada_agendada" } : {}),
      } })
      if (!data.llamada_confirmada_at) await tx.lead.updateMany({ where: { id: leadId, estado_pipeline: "llamada_agendada" }, data: { estado_pipeline: "llamada_solicitada", llamada_agendada_at: null } })
    }
    return tx.contactoComercial.findUniqueOrThrow({ where: { id: contactoId! }, include: detalle })
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
}
