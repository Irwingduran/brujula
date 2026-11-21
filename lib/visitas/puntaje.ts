import { VISITA_ITEMS, VISITA_MENSAJE } from "@/lib/visitas/items"
import { SYMPTOMS_CATALOG } from "@/lib/diagnostico/symptoms-catalog"
import type { VisitaExternaInput } from "@/lib/diagnostico/schemas"
import { VERDICTS, type PresenciaTono } from "@/lib/presencia/veredicto"
import { hallazgosDesdeVisita } from "@/lib/presencia/visita"
import {
  COMPONENTES_EXTERNOS,
  DEPENDE_DE,
  peorTono,
  type ComponenteObservado,
  type EstadoComponente,
} from "@/lib/visitas/componentes"

/**
 * Port de scores(), verdict() y sintomasDesde() de brujula-expo/visita.html,
 * para que Brújula calcule veredicto, porcentajes y síntomas de una visita
 * cuyos criterios llegan de fuera (el agente) sin pasar por esa página.
 * Los puntos por opción son copia fiel de `ITEMS[].opts` de visita.html; si
 * cambia allá, cambia aquí. Verificado contra el CSV de Monterrey.
 */

export type VeredictoVisita = "invisible" | "dificil" | "pero" | "bien"
export type Criterios = Record<string, number>

/** Puntos por opción, en el mismo orden que VISITA_ITEMS[].opciones. */
export const VISITA_PUNTOS: Record<string, number[]> = {
  g_nombre: [0, 3],
  g_vende: [0, 2],
  m_ficha: [0, 1, 3],
  m_resenas: [0, 1, 2],
  m_recientes: [0, 1],
  m_rating: [0, -2],
  w_tiene: [0, 2],
  w_movil: [0, 1],
  w_claro: [0, 2],
  w_contacto: [0, 2],
  w_vigente: [0, 1],
  w_compra: [0, 1],
  w_mide: [0, 1, 0],
  r_tiene: [0, 2],
  r_reciente: [0, 2],
  r_bio: [0, 1],
  r_contenido: [0, 1],
  a_anuncios: [0, 0, 0],
  wa_business: [0, 1, 2, 0],
  c_datos: [0, 1, 0],
  c_stand: [0, 1, 0],
}

const EJES_PUNTUADOS = ["enc", "web", "red"] as const
type EjePuntuado = (typeof EJES_PUNTUADOS)[number]

export const MENSAJE_NO_PROBADO = VISITA_MENSAJE.length - 1

/** Índice de la prueba del mensaje a partir de su etiqueta; "No probado" si no coincide. */
export function indiceMensaje(mensaje: string | null | undefined): number {
  const i = VISITA_MENSAJE.findIndex((m) => m.label === mensaje)
  return i === -1 ? MENSAJE_NO_PROBADO : i
}

/**
 * Un criterio cuenta sólo si se verificó: las opciones sin tono ("No aplica",
 * "No verificado") no suman ni al puntaje ni al máximo. Sin sitio / sin redes
 * el eje entero vale 0 aunque no se revise lo demás.
 */
function puntajesVisita(a: Criterios): { pct: Record<EjePuntuado, number>; verificados: number } {
  const s: Record<EjePuntuado, number> = { enc: 0, web: 0, red: 0 }
  const max: Record<EjePuntuado, number> = { enc: 0, web: 0, red: 0 }
  let verificados = 0
  for (const item of VISITA_ITEMS) {
    const i = a[item.id]
    if (i === undefined) continue
    const opcion = item.opciones[i]
    const puntos = VISITA_PUNTOS[item.id]
    if (!opcion || !opcion[1] || !puntos) continue
    verificados++
    if (!(EJES_PUNTUADOS as readonly string[]).includes(item.eje)) continue
    const eje = item.eje as EjePuntuado
    s[eje] += puntos[i] ?? 0
    max[eje] += Math.max(...puntos)
  }
  if (a.w_tiene === 0) { s.web = 0; max.web = 1 }
  if (a.r_tiene === 0) { s.red = 0; max.red = 1 }
  const pct = { enc: 0, web: 0, red: 0 }
  for (const k of EJES_PUNTUADOS) pct[k] = max[k] ? Math.max(0, s[k]) / max[k] : 0
  return { pct, verificados }
}

export function veredictoVisita(a: Criterios, msg: number) {
  const { pct, verificados } = puntajesVisita(a)
  const adsLeak = a.a_anuncios === 1 && (a.w_tiene === 0 || a.w_contacto === 0 || msg === 0 || msg === 1)
  const alerta = a.m_rating === 1 || a.c_stand === 0 || (a.w_movil === 0 && a.w_tiene === 1) || adsLeak
  let key: VeredictoVisita
  if (pct.enc < 0.2 && pct.web < 0.3 && pct.red < 0.4) key = "invisible"
  else if (pct.enc < 0.5) key = "dificil"
  else if (pct.web < 0.6 || pct.red < 0.6 || alerta) key = "pero"
  else key = "bien"
  if (key === "bien" && (msg === 0 || msg === 1)) key = "pero"
  return { key, pct, verificados, alerta, adsLeak }
}

/**
 * Descarta los criterios cuya afirmación presupone lo que no existe: vigencia
 * de un sitio que no hay, actividad de redes que no hay. Ver DEPENDE_DE.
 */
export function depurarDependencias(a: Criterios): Criterios {
  const out: Criterios = { ...a }
  for (const [hijo, padre] of Object.entries(DEPENDE_DE)) {
    if (out[padre] === 0 && out[hijo] !== undefined) delete out[hijo]
  }
  return out
}

/**
 * Criterios → síntomas del catálogo, sin truncar. Sólo los que se pueden
 * sostener desde fuera. Las reglas de presencia coinciden con la definición
 * del catálogo interno: `sin_presencia_digital` es no tener sitio ni ficha de
 * Google, y el caso de redes vive en `sin_redes_sociales`.
 */
function sintomasCrudos(a: Criterios, msg: number): string[] {
  const ids: string[] = []
  const no = (id: string) => a[id] === 0
  if (no("w_tiene") && no("m_ficha")) ids.push("sin_presencia_digital")
  if (no("r_tiene")) ids.push("sin_redes_sociales")
  if (no("m_ficha") || no("g_vende") || no("g_nombre")) ids.push("sin_google_business")
  if (no("m_resenas")) ids.push("sin_resenas")
  else if (a.m_rating === 1 || no("m_recientes")) ids.push("reputacion_no_gestionada")
  if (no("w_vigente") || no("r_reciente")) ids.push("presencia_desactualizada")
  if (a.a_anuncios === 1 && (no("w_mide") || a.w_mide === undefined)) ids.push("publicidad_sin_medicion")
  else if (no("w_mide")) ids.push("sin_metricas")
  if (no("c_datos") || a.wa_business === 0) ids.push("comunicacion_fragmentada")
  if (msg === 0 || msg === 1 || no("w_contacto")) ids.push("sin_embudo_ventas")
  const conocidos = new Set(SYMPTOMS_CATALOG.map((s) => s.id))
  return ids.filter((id) => conocidos.has(id))
}

/** Criterios → síntomas del catálogo, como los guarda la visita: máximo 5. */
export function sintomasDesdeCriterios(a: Criterios, msg: number): string[] {
  return sintomasCrudos(depurarDependencias(a), msg).slice(0, 5)
}

/**
 * El cuadro completo para el agente validador: por cada componente observable,
 * `falla`, `sano` o `no_observado`, con el peor tono de sus criterios. A
 * diferencia de `sintomasDesdeCriterios`, esto NO se trunca: el silencio del
 * lado externo deja de ser ambiguo, porque `sano` significa que se miró y
 * estaba bien, no que no cupo en el tope de 5.
 */
export function estadoComponentes(a: Criterios, msg: number): ComponenteObservado[] {
  const depurado = depurarDependencias(a)
  const fallas = new Set(sintomasCrudos(depurado, msg))
  const porItem = new Map(VISITA_ITEMS.map((i) => [i.id, i]))

  return Object.entries(COMPONENTES_EXTERNOS).map(([componente, def]) => {
    const observados: string[] = []
    const descartados: string[] = []
    const tonos: PresenciaTono[] = []
    for (const criterio of def.criterios) {
      if (a[criterio] !== undefined && depurado[criterio] === undefined) {
        descartados.push(criterio)
        continue
      }
      const i = depurado[criterio]
      const tono = i === undefined ? undefined : porItem.get(criterio)?.opciones[i]?.[1]
      if (!tono) continue
      observados.push(criterio)
      tonos.push(tono)
    }
    const estado: EstadoComponente = fallas.has(componente)
      ? "falla"
      : observados.length
        ? "sano"
        : "no_observado"
    return {
      componente,
      estado,
      tono: peorTono(tonos),
      fuerza: def.fuerza,
      criterios_observados: observados,
      criterios_descartados: descartados,
    }
  })
}

export interface DatosVisitaAgente {
  codigo: string
  fecha: string
  negocio: string
  vende?: string | null
  ciudad?: string | null
  giro?: string | null
  url?: string | null
  red?: string | null
  competidor?: string | null
  mensaje?: string | null
  criterios: Criterios
  /** Notas en concreto (lo que el agente dejó en `notas`). */
  evidencia?: string | null
}

/**
 * Arma la VisitaExternaInput completa (lo que visita.html guardaba en el CSV)
 * a partir de los criterios depurados del agente. `c_stand` nunca entra.
 */
export function construirVisitaExterna(d: DatosVisitaAgente, campana = "agente_v0"): VisitaExternaInput {
  const criterios = Object.fromEntries(Object.entries(d.criterios).filter(([id]) => id !== "c_stand"))
  const msg = indiceMensaje(d.mensaje)
  const v = veredictoVisita(criterios, msg)
  const base = {
    codigo: d.codigo,
    codigo_corto: d.codigo.slice(-5).toUpperCase(),
    campana,
    fecha: d.fecha,
    negocio: d.negocio,
    stand: null,
    vende: d.vende ?? null,
    ciudad: d.ciudad ?? null,
    giro: d.giro ?? null,
    url: d.url ?? null,
    red: d.red ?? null,
    competidor: d.competidor ?? null,
    veredicto: v.key,
    veredicto_titulo: VERDICTS[v.key].titulo,
    enc: Math.round(v.pct.enc * 100),
    web: Math.round(v.pct.web * 100),
    red_pct: Math.round(v.pct.red * 100),
    mensaje: VISITA_MENSAJE[msg].label,
    criterios,
    evidencia: d.evidencia?.trim() ?? "",
    sintomas: sintomasDesdeCriterios(criterios, msg),
    hallazgos: [] as string[],
  }
  const hallazgos = hallazgosDesdeVisita(base).map((h) => h.texto).slice(0, 6)
  return { ...base, hallazgos }
}
