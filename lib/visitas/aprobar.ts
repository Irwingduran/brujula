import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { hostDe } from "@/lib/visitas/externa"
import { construirVisitaExterna, type Criterios } from "@/lib/visitas/puntaje"
import type { EntradaVisitaAgente } from "@/lib/visitas/agente"

/**
 * Decisión del dueño sobre una visita del agente (docs/AGENTE_VISITA_EXTERNA.md).
 * Aprobar la materializa como VisitaExterna (campana "agente_v0") y, si el
 * lead no tiene ya una visita a mano, la vincula para que el resultado
 * público, el correo y los prompts la lean por el mismo camino de siempre.
 */

export const CAMPANA_AGENTE = "agente_v0"

export function visitasAutomaticas(): boolean {
  return process.env.AGENTE_VISITAS_AUTOMATICAS === "1"
}

export type ResultadoAprobar =
  | { ok: true; visitaExternaId: string; vinculada: boolean }
  | { ok: false; error: string }

export async function aprobarVisitaAgente(id: string, comentario?: string | null): Promise<ResultadoAprobar> {
  const v = await prisma.visitaAgente.findUnique({
    where: { id },
    include: { lead: { select: { id: true, visita: { select: { id: true } } } } },
  })
  if (!v) return { ok: false, error: "Visita no encontrada." }
  if (v.estado === "aprobada" && v.visita_externa_id) return { ok: true, visitaExternaId: v.visita_externa_id, vinculada: false }
  if (v.estado !== "lista") return { ok: false, error: `Sólo se aprueba una visita en estado «lista»; ésta está «${v.estado}».` }

  const criterios = (v.criterios as Criterios | null) ?? {}
  if (Object.keys(criterios).length === 0) return { ok: false, error: "La visita no trae ningún criterio con evidencia; no hay nada que aprobar." }

  const entrada = v.entrada as unknown as EntradaVisitaAgente
  const encontrado = (v.negocio_encontrado as { nombre?: string } | null) ?? null
  const input = construirVisitaExterna({
    codigo: v.id,
    fecha: (v.recibido_at ?? new Date()).toISOString(),
    negocio: encontrado?.nombre?.trim() || entrada.negocio,
    vende: entrada.vende,
    ciudad: entrada.ciudad,
    giro: entrada.giro,
    url: entrada.url,
    red: entrada.red,
    competidor: v.competidor,
    mensaje: v.mensaje,
    criterios,
    evidencia: v.notas,
  }, CAMPANA_AGENTE)

  // Lead.visita es 1:1: si ya tiene una a mano (expo), la del agente queda
  // sólo como comparación y no se vincula.
  const vincular = !!v.lead && !v.lead.visita
  const ahora = new Date()

  const visitaExterna = await prisma.$transaction(async (tx) => {
    const creada = await tx.visitaExterna.create({
      data: {
        codigo: input.codigo,
        codigo_corto: input.codigo_corto,
        campana: input.campana,
        fecha: new Date(input.fecha),
        negocio: input.negocio,
        stand: null,
        vende: input.vende,
        ciudad: input.ciudad,
        giro: input.giro,
        url: input.url,
        host: hostDe(input.url),
        red: input.red,
        competidor: input.competidor,
        veredicto: input.veredicto,
        veredicto_titulo: input.veredicto_titulo,
        enc: input.enc,
        web: input.web,
        red_pct: input.red_pct,
        mensaje: input.mensaje,
        criterios: input.criterios,
        evidencia: input.evidencia,
        hallazgos: input.hallazgos,
        sintomas: input.sintomas,
        raw_json: (v.resultado_raw ?? {}) as Prisma.InputJsonValue,
        ...(vincular ? { lead_id: v.lead!.id, vinculo: "agente", vinculado_at: ahora } : {}),
      },
    })
    await tx.visitaAgente.update({
      where: { id },
      data: { estado: "aprobada", revisado_at: ahora, revision_comentario: comentario?.trim() || null, visita_externa_id: creada.id },
    })
    return creada
  })

  return { ok: true, visitaExternaId: visitaExterna.id, vinculada: vincular }
}

export async function rechazarVisitaAgente(id: string, comentario?: string | null): Promise<{ ok: true } | { ok: false; error: string }> {
  const v = await prisma.visitaAgente.findUnique({ where: { id }, select: { estado: true } })
  if (!v) return { ok: false, error: "Visita no encontrada." }
  if (!["lista", "fallida"].includes(v.estado)) return { ok: false, error: `No se puede rechazar una visita «${v.estado}».` }
  await prisma.visitaAgente.update({
    where: { id },
    data: { estado: "rechazada", revisado_at: new Date(), revision_comentario: comentario?.trim() || null },
  })
  return { ok: true }
}
