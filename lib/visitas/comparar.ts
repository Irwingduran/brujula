import { VISITA_ITEMS, type VisitaEje } from "@/lib/visitas/items"
import { calcularVeredicto, type PresenciaTono } from "@/lib/presencia/veredicto"
import type { PresenciaAnalysis, WebsiteAnalysis } from "@/lib/ai/contracts"
import type { EvidenciaCriterio } from "@/lib/visitas/agente-resultado"
import type { Criterios } from "@/lib/visitas/puntaje"

/**
 * Fase sombra: los 22 criterios en tres columnas (agente / Google Places /
 * a mano) para ver criterio por criterio dónde acierta y dónde falla el
 * agente. La referencia es "a mano" si existe (visita de expo del mismo
 * lead) y, si no, Places en los criterios que Places sabe llenar.
 */

export interface Celda {
  opcion: number | null
  texto: string
  tono: PresenciaTono | ""
}

export interface FilaComparacion {
  id: string
  eje: VisitaEje
  agente: (Celda & { evidencia: EvidenciaCriterio | null }) | null
  places: Celda | null
  mano: Celda | null
  /** null = no hay con qué comparar; true/false = coincide con la referencia. */
  coincide: boolean | null
  referencia: "mano" | "places" | null
}

const ITEMS = new Map(VISITA_ITEMS.map((i) => [i.id, i]))

function celdaDesdeOpcion(id: string, opcion: number | undefined): Celda | null {
  const item = ITEMS.get(id)
  if (!item || opcion === undefined) return null
  const op = item.opciones[opcion]
  if (!op) return null
  return { opcion, texto: op[0] || "(neutro)", tono: op[1] }
}

/**
 * Lo que Places/sitio dicen de cada criterio, traducido al índice de opción
 * de la visita. calcularVeredicto() usa los mismos ids y textos que
 * VISITA_ITEMS; cuando el texto no es idéntico (p. ej. m_rating trae la
 * calificación real) se cae al tono.
 */
export function criteriosDesdePlaces(presencia: PresenciaAnalysis | null | undefined, website: WebsiteAnalysis | null | undefined, url_sitio: string | null | undefined): Record<string, Celda> {
  const v = calcularVeredicto({ presencia: presencia ?? null, website: website ?? null, url_sitio: url_sitio ?? null })
  const out: Record<string, Celda> = {}
  if (!v) return out
  for (const h of v.hallazgos) {
    const item = ITEMS.get(h.id)
    if (!item) continue
    let idx = item.opciones.findIndex((o) => o[0] === h.texto)
    if (idx === -1) idx = item.opciones.findIndex((o) => o[1] === h.tono)
    out[h.id] = { opcion: idx === -1 ? null : idx, texto: h.texto, tono: h.tono }
  }
  return out
}

export function filasComparacion(
  agente: Criterios | null | undefined,
  evidencia: Record<string, EvidenciaCriterio> | null | undefined,
  places: Record<string, Celda> | null | undefined,
  mano: Criterios | null | undefined,
): FilaComparacion[] {
  return VISITA_ITEMS.filter((i) => i.id !== "c_stand").map((item) => {
    const a = celdaDesdeOpcion(item.id, agente?.[item.id])
    const p = places?.[item.id] ?? null
    const m = celdaDesdeOpcion(item.id, mano?.[item.id])
    const ref = m ? "mano" : p ? "places" : null
    const refCelda = m ?? p
    let coincide: boolean | null = null
    if (a && refCelda) {
      coincide = refCelda.opcion !== null ? a.opcion === refCelda.opcion : a.tono === refCelda.tono
    }
    return {
      id: item.id,
      eje: item.eje,
      agente: a ? { ...a, evidencia: evidencia?.[item.id] ?? null } : null,
      places: p,
      mano: m,
      coincide,
      referencia: ref,
    }
  })
}

export function tasaCoincidencia(filas: FilaComparacion[]): { aciertos: number; comparados: number } {
  const comparadas = filas.filter((f) => f.coincide !== null)
  return { aciertos: comparadas.filter((f) => f.coincide).length, comparados: comparadas.length }
}
