import type { EvidenceItem } from "@/lib/ai/contracts"
import type { PresenciaResumen, VisitaExternaInput } from "@/lib/diagnostico/schemas"
import { VERDICTS, type PresenciaHallazgo, type PresenciaTono } from "@/lib/presencia/veredicto"
import { VISITA_ITEMS, VISITA_MENSAJE, VISITA_EJE_A_PRESENCIA } from "@/lib/visitas/items"

/**
 * Convierte la revisión a mano (VisitaExterna) en lo mismo que produce
 * calcularVeredicto() desde Google/sitio, para que el resultado público, el
 * correo y los prompts la traten igual. Reproduce showCard() de visita.html:
 * líneas por criterio, anuncios que llevan a un hoyo, competidor y prueba del
 * mensaje, malas primero.
 */

const ORDEN_TONO: Record<PresenciaTono, number> = { bad: 0, mid: 1, good: 2 }

function indiceMensaje(mensaje: string | null | undefined): number {
  const i = VISITA_MENSAJE.findIndex((m) => m.label === mensaje)
  return i === -1 ? 4 : i
}

export function hallazgosDesdeVisita(v: VisitaExternaInput): PresenciaHallazgo[] {
  const a = v.criterios
  const msg = indiceMensaje(v.mensaje)
  const found: PresenciaHallazgo[] = []

  for (const item of VISITA_ITEMS) {
    const i = a[item.id]
    if (i === undefined) continue
    const opcion = item.opciones[i]
    if (!opcion || !opcion[0] || !opcion[1]) continue
    found.push({ id: `visita.${item.id}`, eje: VISITA_EJE_A_PRESENCIA[item.eje], texto: opcion[0], tono: opcion[1] })
  }

  const adsLeak = a.a_anuncios === 1 && (a.w_tiene === 0 || a.w_contacto === 0 || msg === 0 || msg === 1)
  if (adsLeak) {
    const hoyo = a.w_tiene === 0 ? "a redes sin sitio propio" : a.w_contacto === 0 ? "a un sitio sin contacto inmediato" : "a mensajes que nadie respondió"
    const idx = found.findIndex((f) => f.id === "visita.a_anuncios")
    if (idx >= 0) found.splice(idx, 1)
    found.unshift({ id: "visita.anuncios_hoyo", eje: "vivo", texto: `Estás pagando anuncios que mandan ${hoyo}. Ese dinero se está yendo.`, tono: "bad" })
  }

  if (v.competidor && a.g_vende === 0) {
    found.unshift({
      id: "visita.competidor",
      eje: "enc",
      texto: `Cuando alguien busca "${v.vende || "lo que vendes"}" en ${v.ciudad || "tu ciudad"}, aparece ${v.competidor}. Tú no.`,
      tono: "bad",
    })
  }

  const prueba = VISITA_MENSAJE[msg]
  if (prueba.texto && prueba.tono) {
    found.unshift({ id: "visita.mensaje", eje: "vivo", texto: prueba.texto, tono: prueba.tono })
  }

  return found.sort((x, y) => ORDEN_TONO[x.tono] - ORDEN_TONO[y.tono])
}

export function presenciaDesdeVisita(v: VisitaExternaInput): PresenciaResumen {
  const a = v.criterios
  const msg = indiceMensaje(v.mensaje)
  const adsLeak = a.a_anuncios === 1 && (a.w_tiene === 0 || a.w_contacto === 0 || msg === 0 || msg === 1)
  const alerta = a.m_rating === 1 || a.c_stand === 0 || (a.w_movil === 0 && a.w_tiene === 1) || adsLeak
  const verificados = VISITA_ITEMS.filter((item) => {
    const i = a[item.id]
    return i !== undefined && !!item.opciones[i]?.[1]
  }).length

  return {
    key: v.veredicto,
    ...VERDICTS[v.veredicto],
    ejes: { enc: v.enc, web: v.web, vivo: v.red_pct },
    hallazgos: hallazgosDesdeVisita(v),
    sintomaIds: v.sintomas,
    alerta,
    verificados,
    nombre_negocio: v.negocio,
    ciudad: v.ciudad ?? undefined,
    consultado_at: v.fecha,
    visita: {
      codigo_corto: v.codigo_corto,
      campana: v.campana,
      fecha: v.fecha,
      stand: v.stand,
      competidor: v.competidor,
      evidencia: v.evidencia,
    },
  }
}

/**
 * Evidencia "observada" de la visita: un item por hallazgo (para que los
 * síntomas puedan citarla con visita.*) más las notas en concreto, que son lo
 * más específico que tenemos del negocio.
 */
export function buildVisitaEvidence(v: VisitaExternaInput): EvidenceItem[] {
  const meta = { campana: v.campana, codigo: v.codigo, stand: v.stand ?? undefined }
  const items: EvidenceItem[] = hallazgosDesdeVisita(v).map((h) => ({
    id: h.id,
    source: "visita",
    field: h.id.replace(/^visita\./, ""),
    rawValue: h.texto,
    normalizedValue: h.texto,
    reliability: "observed",
    collectedAt: v.fecha,
    metadata: { ...meta, tono: h.tono },
  }))
  items.push({
    id: "visita.veredicto",
    source: "visita",
    field: "veredicto",
    rawValue: v.veredicto,
    normalizedValue: v.veredicto_titulo,
    reliability: "observed",
    collectedAt: v.fecha,
    metadata: { ...meta, enc: v.enc, web: v.web, red: v.red_pct },
  })
  if (v.evidencia.trim()) {
    items.push({
      id: "visita.notas",
      source: "visita",
      field: "notas",
      rawValue: v.evidencia,
      normalizedValue: v.evidencia,
      reliability: "observed",
      collectedAt: v.fecha,
      metadata: meta,
    })
  }
  return items
}

const CAMPANA_LABEL: Record<string, string> = {
  expo_pyme_2026: "Expo PyME Monterrey 2026",
  agente_v0: "la revisión por fuera",
}

/** Campañas en las que la visita se hizo en persona y el dueño recibió una tarjeta. */
const CAMPANAS_EN_PERSONA = new Set(["expo_pyme_2026"])

/**
 * Una visita en persona (expo) ya se le entregó al dueño como tarjeta; la del
 * agente la hizo alguien por fuera y el dueño no la ha visto. Los textos del
 * resultado y de los prompts cambian con eso.
 */
export function esVisitaEnPersona(campana: string): boolean {
  return CAMPANAS_EN_PERSONA.has(campana)
}

export function fechaVisitaLarga(iso: string): string {
  return new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "long", timeZone: "America/Monterrey" })
}

export function campanaLabel(campana: string): string {
  return CAMPANA_LABEL[campana] ?? campana
}

/**
 * Bloque para los prompts. En persona: lo que ya le dijimos al dueño con la
 * tarjeta. Por fuera (agente): lo que vimos sin que él lo sepa todavía.
 */
export function resumirVisita(v: VisitaExternaInput): string {
  const hallazgos = hallazgosDesdeVisita(v)
  const lineas = hallazgos.map((h) => `- [${h.tono === "bad" ? "MAL" : h.tono === "mid" ? "REGULAR" : "BIEN"}] ${h.texto} (evidencia: ${h.id})`)
  const enPersona = esVisitaEnPersona(v.campana)
  const negocio = `«${v.negocio}»${v.ciudad ? ` (${v.ciudad})` : ""}`
  return [
    enPersona
      ? `BRÚJULA YA VISITÓ ESTE NEGOCIO. El ${fechaVisitaLarga(v.fecha)}, en ${campanaLabel(v.campana)}${v.stand ? ` (stand ${v.stand})` : ""}, revisamos a mano ${negocio} como lo haría un cliente que no lo conoce y le entregamos una tarjeta en persona con este veredicto: "${v.veredicto_titulo}".`
      : `BRÚJULA YA REVISÓ ESTE NEGOCIO POR FUERA. El ${fechaVisitaLarga(v.fecha)} revisamos ${negocio} en Google, Maps, su sitio y sus redes como lo haría un cliente que no lo conoce, con este veredicto: "${v.veredicto_titulo}".`,
    `Ejes que vimos: ¿Te encuentran? ${v.enc}% · ¿Te entienden? ${v.web}% · ¿Estás vivo? ${v.red_pct}%.`,
    ...lineas,
    v.evidencia.trim() ? `En concreto (notas tomadas durante la revisión): ${v.evidencia.trim()}` : "",
    `Esta lectura es OBSERVADA por nosotros, no declarada por el negocio: pesa más que lo que dice el cuestionario cuando se contradicen.`,
    enPersona
      ? `Retoma esa conversación: el dueño ya leyó la tarjeta. No presentes estos hallazgos como novedad ("vimos que...") sino como continuación ("como te dijimos en la expo...", "en la tarjeta te contamos que..."), y conecta lo que vimos desde fuera con lo que ahora nos contó desde dentro.`
      : `El dueño NO ha visto esta revisión: preséntala como lo que vimos desde fuera ("revisamos cómo te encuentra un cliente nuevo y..."), sin hablar de tarjeta, stand ni expo, y conecta lo que vimos desde fuera con lo que nos contó desde dentro.`,
  ].filter(Boolean).join("\n")
}
