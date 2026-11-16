import { prisma } from "@/lib/prisma"
import type { VisitaExterna } from "@prisma/client"
import type { VisitaExternaInput } from "@/lib/diagnostico/schemas"
import { parseVisitasCsv, hostDe, codigoCorto, type VisitaCsvRow } from "@/lib/visitas/csv"

export interface ImportacionResultado {
  nuevas: number
  actualizadas: number
  errores: { fila: number; negocio: string; error: string }[]
}

/**
 * Importa el CSV de visita.html. Idempotente: la misma visita (mismo `id`)
 * se actualiza en vez de duplicarse, y el vínculo con el lead y la campaña
 * original se conservan.
 */
export async function importarVisitasCsv(text: string, campana: string): Promise<ImportacionResultado> {
  const { visitas, errores } = parseVisitasCsv(text)
  let nuevas = 0
  let actualizadas = 0

  for (const row of visitas) {
    const data = rowADatos(row, campana)
    const existente = await prisma.visitaExterna.findUnique({ where: { codigo: row.id }, select: { id: true } })
    if (existente) {
      // La campaña con la que entró se conserva: reimportar no re-etiqueta.
      const { campana: _campana, ...sinCampana } = data
      await prisma.visitaExterna.update({ where: { codigo: row.id }, data: sinCampana })
      actualizadas++
    } else {
      await prisma.visitaExterna.create({ data })
      nuevas++
    }
  }

  return { nuevas, actualizadas, errores }
}

function rowADatos(row: VisitaCsvRow, campana: string) {
  return {
    codigo: row.id,
    codigo_corto: codigoCorto(row.id),
    campana,
    fecha: row.fecha,
    negocio: row.negocio,
    stand: row.stand,
    vende: row.vende,
    ciudad: row.ciudad,
    giro: row.giro,
    url: row.url,
    host: hostDe(row.url),
    red: row.red,
    competidor: row.competidor,
    veredicto: row.veredicto,
    veredicto_titulo: row.veredicto_titulo,
    enc: row.enc,
    web: row.web,
    red_pct: row.red_pct,
    mensaje: row.mensaje,
    criterios: row.criterios,
    evidencia: row.evidencia,
    hallazgos: row.hallazgos,
    sintomas: row.sintomas,
    raw_json: row as object,
  }
}

/** Forma con la que la visita entra al pipeline (FormularioCampos.visita). */
export function visitaComoInput(v: VisitaExterna): VisitaExternaInput {
  return {
    codigo: v.codigo,
    codigo_corto: v.codigo_corto,
    campana: v.campana,
    fecha: v.fecha.toISOString(),
    negocio: v.negocio,
    stand: v.stand,
    vende: v.vende,
    ciudad: v.ciudad,
    giro: v.giro,
    url: v.url,
    red: v.red,
    competidor: v.competidor,
    veredicto: v.veredicto as VisitaExternaInput["veredicto"],
    veredicto_titulo: v.veredicto_titulo,
    enc: v.enc,
    web: v.web,
    red_pct: v.red_pct,
    mensaje: v.mensaje,
    criterios: (v.criterios ?? {}) as Record<string, number>,
    evidencia: v.evidencia,
    hallazgos: v.hallazgos,
    sintomas: v.sintomas,
  }
}
