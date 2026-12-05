import { SintomaSchema, type SintomaResult } from "@/lib/diagnostico/schemas"
import { COMPONENTES_EXTERNOS } from "@/lib/visitas/componentes"
import { estadoComponentes, indiceMensaje, type Criterios } from "@/lib/visitas/puntaje"
import { criteriosDesdePlaces } from "@/lib/visitas/comparar"
import { VISITA_ITEMS } from "@/lib/visitas/items"
import type { EvidenciaCriterio } from "@/lib/visitas/agente-resultado"
import type { PresenciaAnalysis, WebsiteAnalysis } from "@/lib/ai/contracts"

/**
 * Lo que se le manda al agente validador (Estocolmo): el diagnóstico interno y
 * lo observado desde fuera, lado a lado, con el vocabulario del contrato
 * (docs/COMPONENTES_VALIDADOR.json).
 *
 * Brújula no concilia: sólo entrega los dos lados con su procedencia. La regla
 * del peor tono y la unión entre productores las aplica Estocolmo.
 */
export const VERSION_CATALOGO = 4

/** Un síntoma que cita la visita no es una segunda observación, es un eco. */
export type Procedencia = "solo_interno" | "cito_visita"

export interface SintomaInterno {
  componente: string
  severidad: number
  confianza: SintomaResult["confidence"]
  procedencia: Procedencia
  citaVisita: string[]
  evidencia: string
}

export interface CriterioExterno {
  id: string
  opcion: number | null
  tono: string | null
  url: string | null
}

export interface ComponenteDeProductor {
  componente: string
  estado: string
  tono: string | null
  fuerza: string
  criterios: CriterioExterno[]
  criteriosDescartados: string[]
}

export interface ProductorExterno {
  id: "visita_agente" | "presencia_exterior"
  fecha: string | null
  componentes: ComponenteDeProductor[]
}

export interface PayloadValidador {
  id: string
  negocioId: string
  versionCatalogo: number
  enviadoAt: string
  interno: {
    diagnosticoId: string
    fecha: string | null
    teniaVisitaVinculada: boolean
    sintomas: SintomaInterno[]
  }
  externo: { productores: ProductorExterno[] }
}

const ITEMS = new Map(VISITA_ITEMS.map((i) => [i.id, i]))

/**
 * La evidencia de visita viaja con ids prefijados `visita.` (lib/presencia/visita.ts),
 * así que la procedencia de cada síntoma se puede leer de sus evidenceIds sin
 * tocar el pipeline.
 */
export function procedenciaDeSintoma(evidenceIds: string[]): { procedencia: Procedencia; citaVisita: string[] } {
  const citas = evidenceIds.filter((id) => id.startsWith("visita."))
  return { procedencia: citas.length ? "cito_visita" : "solo_interno", citaVisita: citas }
}

export function sintomasInternos(sintomasJson: unknown): SintomaInterno[] {
  const parsed = SintomaSchema.array().safeParse(sintomasJson)
  if (!parsed.success) return []
  return parsed.data.map((s) => ({
    componente: s.sintomaId,
    severidad: s.score,
    confianza: s.confidence,
    ...procedenciaDeSintoma(s.evidenceIds),
    evidencia: s.evidencia,
  }))
}

/** Productor `visita_agente`: los criterios que marcó la rutina de visitas. */
export function productorVisitaAgente(
  criterios: Criterios,
  mensaje: string | null,
  evidencia: Record<string, EvidenciaCriterio> | null,
  fecha: Date | string | null,
): ProductorExterno {
  const msg = indiceMensaje(mensaje)
  return {
    id: "visita_agente",
    fecha: fecha ? new Date(fecha).toISOString() : null,
    componentes: estadoComponentes(criterios, msg).map((c) => ({
      componente: c.componente,
      estado: c.estado,
      tono: c.tono,
      fuerza: c.fuerza,
      criterios: c.criterios_observados.map((id) => {
        const opcion = criterios[id]
        return {
          id,
          opcion: opcion ?? null,
          tono: (opcion !== undefined ? ITEMS.get(id)?.opciones[opcion]?.[1] : null) || null,
          url: evidencia?.[id]?.url ?? null,
        }
      }),
      criteriosDescartados: c.criterios_descartados,
    })),
  }
}

/**
 * Productor `presencia_exterior`: el módulo por reglas desde el sitio y Google
 * Places, sin visita. Sus criterios se traducen al índice de opción de la
 * visita con `criteriosDesdePlaces`, pero NO todos son traducibles: los suyos
 * propios (v_sitio, v_resena, v_redes) no existen en VISITA_ITEMS y por eso no
 * alimentan ningún componente del contrato todavía. Sin datos devuelve null:
 * el productor es opcional, no un productor vacío.
 */
export function productorPresenciaExterior(
  presencia: PresenciaAnalysis | null,
  website: WebsiteAnalysis | null,
  url_sitio: string | null,
  fecha: Date | string | null,
): ProductorExterno | null {
  const celdas = criteriosDesdePlaces(presencia, website, url_sitio)
  const ids = Object.keys(celdas)
  if (!ids.length) return null

  const criterios: Criterios = {}
  for (const [id, celda] of Object.entries(celdas)) {
    if (celda.opcion !== null) criterios[id] = celda.opcion
  }
  const observadosPorComponente = estadoComponentes(criterios, indiceMensaje(null))

  return {
    id: "presencia_exterior",
    fecha: fecha ? new Date(fecha).toISOString() : null,
    componentes: observadosPorComponente
      // Este productor no observa todo: lo que no tocó se omite en vez de
      // viajar como `no_observado` indistinguible de un criterio en blanco.
      .filter((c) => COMPONENTES_EXTERNOS[c.componente]?.criterios.some((id) => id in criterios))
      .map((c) => ({
        componente: c.componente,
        estado: c.estado,
        tono: c.tono,
        fuerza: c.fuerza,
        criterios: c.criterios_observados.map((id) => ({
          id,
          opcion: celdas[id]?.opcion ?? null,
          tono: celdas[id]?.tono || null,
          url: null,
        })),
        criteriosDescartados: c.criterios_descartados,
      })),
  }
}
