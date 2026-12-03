/**
 * Los valores que admite cada estado del seguimiento, en un solo lugar.
 *
 * Existen porque hasta ahora el significado vivía en un comentario del
 * esquema, así que nada impedía guardar "aprovado" o "Pendiente". En cuanto
 * Lisboa empiece a escribir (PR4) eso iba a pasar, y un estado mal escrito no
 * falla: simplemente desaparece de las listas que filtran por él.
 *
 * La base los hace cumplir con restricciones CHECK (migración
 * 20261202130000_estados_con_check). Si agregas un valor aquí, agrégalo
 * también a su CHECK: hay una prueba que compara las dos listas y falla si se
 * desalinean.
 *
 * Los canales, finalidades y fuentes del consentimiento NO viven aquí: están
 * en lib/agentes/consentimiento.ts, junto a la regla que los usa.
 */

// ── Tareas de seguimiento ──────────────────────────────────────────────────
export const TIPOS_TAREA = ["post_diagnostico", "sin_respuesta", "posventa", "reactivacion"] as const
export type TipoTarea = (typeof TIPOS_TAREA)[number]

export const ESTADOS_TAREA = ["pendiente", "en_proceso", "completada", "cancelada"] as const
export type EstadoTarea = (typeof ESTADOS_TAREA)[number]

/**
 * `TareaSeguimiento.resultado` se queda SIN CHECK por ahora: la lista que
 * propone la orden de Lisboa (borrador_listo, sin_accion, requiere_humano,
 * cliente_respondio, descartar) todavía no la confirma el dueño, y poner una
 * restricción incompleta haría fallar escrituras legítimas del PR4.
 */
export const RESULTADOS_TAREA_PROPUESTOS = [
  "borrador_listo",
  "sin_accion",
  "requiere_humano",
  "cliente_respondio",
  "descartar",
] as const

// ── Borradores ─────────────────────────────────────────────────────────────
export const CANALES_BORRADOR = ["whatsapp", "email"] as const
export type CanalBorrador = (typeof CANALES_BORRADOR)[number]

export const ESTADOS_BORRADOR = [
  "pendiente",
  "aprobado",
  "editado",
  "rechazado",
  "enviado",
  "descartado",
] as const
export type EstadoBorrador = (typeof ESTADOS_BORRADOR)[number]

/** Quién lo escribió: el agente, o el dueño pegándolo a mano. */
export const AUTORES_BORRADOR = ["lisboa", "admin"] as const
export type AutorBorrador = (typeof AUTORES_BORRADOR)[number]

/** Los que todavía se pueden aprobar o cambiar; lo demás ya está cerrado. */
export const ESTADOS_BORRADOR_VIVOS = ["pendiente", "aprobado", "editado"] as const

// ── Señales ────────────────────────────────────────────────────────────────
export const TIPOS_SENAL = [
  "sin_consentimiento",
  "dato_faltante",
  "en_riesgo",
  "listo_siguiente_modulo",
  "requiere_humano",
  "otro",
] as const
export type TipoSenal = (typeof TIPOS_SENAL)[number]

// ── Plan y módulos ─────────────────────────────────────────────────────────
export const PERIODICIDADES = ["unico", "mensual"] as const
export type Periodicidad = (typeof PERIODICIDADES)[number]

export const ESTADOS_PLAN = ["propuesto", "activo", "pausado", "cerrado"] as const
export type EstadoPlan = (typeof ESTADOS_PLAN)[number]

export const ESTADOS_PLAN_MODULO = [
  "sugerido",
  "contratado",
  "en_curso",
  "entregado",
  "cancelado",
] as const
export type EstadoPlanModulo = (typeof ESTADOS_PLAN_MODULO)[number]

// ── Contacto y su historial ────────────────────────────────────────────────
/** Cómo se le habla. NULL = lo que diga el ajuste general. */
export const TRATOS = ["tu", "usted"] as const
export type Trato = (typeof TRATOS)[number]

/** De dónde salió. NULL = sin clasificar. */
export const ORIGENES_TIPO = ["web", "evento", "referido"] as const
export type OrigenTipo = (typeof ORIGENES_TIPO)[number]

/** Quién escribió un evento del historial. */
export const AUTORES_TIPO = ["admin", "agente", "sistema"] as const
export type AutorTipo = (typeof AUTORES_TIPO)[number]
