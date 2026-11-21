import type { PresenciaTono } from "@/lib/presencia/veredicto"

/**
 * Qué criterios de la visita alimentan cada síntoma del catálogo, y con qué
 * fuerza. Única fuente de verdad: la usan `estadoComponentes`
 * (lib/visitas/puntaje.ts), que es lo que viaja al agente validador, y
 * `scripts/exportar-componentes.ts`, que genera el contrato.
 *
 * Los síntomas que no aparecen aquí sólo puede verlos el diagnóstico interno:
 * son cosas de adentro del negocio que no se observan desde fuera, así que
 * para el validador son siempre "no observable" por construcción, no por fallo.
 */
export type FuerzaEvidencia = "observacion_directa" | "indicio"

export interface ComponenteExterno {
  criterios: string[]
  fuerza: FuerzaEvidencia
  nota?: string
}

export const COMPONENTES_EXTERNOS: Record<string, ComponenteExterno> = {
  sin_presencia_digital: {
    criterios: ["w_tiene", "m_ficha"],
    fuerza: "observacion_directa",
    nota: "Ni sitio web ni ficha de Google, igual que la definición del catálogo. Hasta la v2 esta regla exigía «ni sitio ni redes», que es otra cosa; el caso de redes se reporta ahora en sin_redes_sociales.",
  },
  sin_redes_sociales: {
    criterios: ["r_tiene"],
    fuerza: "observacion_directa",
    nota: "Componente nuevo en la v3. Antes este caso se reportaba dentro de sin_presencia_digital, que en el catálogo interno significa otra cosa.",
  },
  presencia_desactualizada: {
    criterios: ["w_vigente", "r_reciente"],
    fuerza: "observacion_directa",
    nota: "Sólo se evalúa sobre lo que existe: sin sitio no se juzga su vigencia, y sin redes no se juzga su actividad (ver dependencias_entre_criterios).",
  },
  sin_google_business: {
    criterios: ["m_ficha", "g_vende", "g_nombre"],
    fuerza: "observacion_directa",
    nota: "g_nombre se mapea aquí desde la v3: no aparecer al buscar tu propio nombre y ciudad es la señal más fuerte de no estar en búsquedas locales.",
  },
  sin_resenas: {
    criterios: ["m_resenas"],
    fuerza: "observacion_directa",
  },
  reputacion_no_gestionada: {
    criterios: ["m_rating", "m_recientes"],
    fuerza: "observacion_directa",
  },
  publicidad_sin_medicion: {
    criterios: ["a_anuncios", "w_mide"],
    fuerza: "observacion_directa",
  },
  sin_metricas: {
    criterios: ["w_mide"],
    fuerza: "indicio",
    nota: "Desde fuera sólo se ve si la página carga herramientas de medición, no si alguien mira los datos.",
  },
  comunicacion_fragmentada: {
    criterios: ["c_datos", "wa_business"],
    fuerza: "observacion_directa",
  },
  sin_embudo_ventas: {
    criterios: ["w_contacto"],
    fuerza: "indicio",
    nota: "La prueba de WhatsApp no se está ejecutando (el agente manda «No probado» por no tener número propio), así que hoy este síntoma depende sólo de w_contacto: que el sitio ofrezca una forma de contacto. Es un indicio de embudo, no el embudo.",
  },
}

/**
 * Criterios de vigencia cuya afirmación presupone que existe lo que miden. La
 * vigencia de un sitio que no existe, o la actividad de redes que no existen,
 * no es una observación: es ruido que hacía salir juntos síntomas
 * contradictorios. El agente puede mandarlos y la depuración de evidencia no
 * valida dependencias entre criterios, así que se descartan antes de derivar
 * síntomas.
 *
 * A propósito NO cubre el resto de los criterios de sitio (w_mide, w_contacto,
 * w_claro, w_movil, w_compra). Descartarlos también le quitaba hallazgos
 * ciertos al negocio más invisible: uno sin sitio pero con redes y ficha
 * pasaba de tres síntomas a uno, porque `sin_metricas` y `sin_embudo_ventas`
 * dejaban de dispararse. Que un negocio sin sitio no mida nada ni tenga embudo
 * es verdad, no un artefacto; lo que está mal redactado es la línea de la
 * tarjeta, y eso se arregla en el texto, no borrando el síntoma.
 */
export const DEPENDE_DE: Record<string, string> = {
  w_vigente: "w_tiene",
  r_reciente: "r_tiene",
}

/** Pares que nunca salen juntos del lado externo porque la regla los decide con un if/else. */
export const EXCLUYENTES_EN_EL_EXTERNO = [
  {
    componentes: ["sin_resenas", "reputacion_no_gestionada"],
    motivo: "Sin reseñas se reporta lo primero; con reseñas pero mal atendidas, lo segundo. Jamás los dos.",
  },
  {
    componentes: ["publicidad_sin_medicion", "sin_metricas"],
    motivo:
      "Los decide la misma observación (w_mide) con un if/else: con anuncios activos sale el primero, sin anuncios el segundo. Una sola observación, nunca dos evidencias.",
  },
]

/**
 * Criterios que alimentan más de un componente: los dos componentes se apoyan
 * en la MISMA observación, así que no son dos evidencias independientes. Se
 * deriva del mapa de arriba para que no se desincronice.
 */
export function correlacionadosEnElExterno(): { criterio: string; componentes: string[] }[] {
  const porCriterio = new Map<string, string[]>()
  for (const [componente, def] of Object.entries(COMPONENTES_EXTERNOS)) {
    for (const criterio of def.criterios) {
      porCriterio.set(criterio, [...(porCriterio.get(criterio) ?? []), componente])
    }
  }
  return [...porCriterio.entries()]
    .filter(([, componentes]) => componentes.length > 1)
    .map(([criterio, componentes]) => ({ criterio, componentes }))
}

/** Estado de un componente observable, tal como lo reporta el lado externo. */
export type EstadoComponente = "falla" | "sano" | "no_observado"

export interface ComponenteObservado {
  componente: string
  estado: EstadoComponente
  /** Peor tono entre los criterios observados; null si no se observó ninguno. */
  tono: PresenciaTono | null
  fuerza: FuerzaEvidencia
  criterios_observados: string[]
  criterios_descartados: string[]
}

const ORDEN_TONO: Record<PresenciaTono, number> = { bad: 0, mid: 1, good: 2 }

/** Peor tono gana: cuando varios criterios sostienen un componente, manda el más malo. */
export function peorTono(tonos: PresenciaTono[]): PresenciaTono | null {
  if (!tonos.length) return null
  return tonos.reduce((peor, t) => (ORDEN_TONO[t] < ORDEN_TONO[peor] ? t : peor), tonos[0])
}
