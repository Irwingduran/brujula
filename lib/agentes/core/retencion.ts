/**
 * Cuánto se guardan la bitácora y la idempotencia de los agentes.
 *
 * Son funciones puras para poder probarlas, y tienen mínimos de seguridad: una
 * variable mal escrita no debe poder borrar la bitácora de golpe. La retención
 * de la bitácora puede tener implicaciones legales, así que el valor final lo
 * confirma el dueño; los de aquí son SUGERIDOS.
 */

export const RETENCION_SUGERIDA = {
  /** Días que se guarda AuditoriaAgente. */
  auditoriaDias: 90,
  /** Días que se guarda IdempotenciaAgente. */
  idempotenciaDias: 7,
} as const

/** Por debajo de esto no se acepta una variable: se usa el valor sugerido. */
export const RETENCION_MINIMA = {
  auditoriaDias: 30,
  idempotenciaDias: 1,
} as const

export function diasDeRetencion(
  nombre: "AGENTES_AUDITORIA_RETENCION_DIAS" | "AGENTES_IDEMPOTENCIA_RETENCION_DIAS",
  env: Record<string, string | undefined> = process.env,
) {
  const esAuditoria = nombre === "AGENTES_AUDITORIA_RETENCION_DIAS"
  const sugerido = esAuditoria ? RETENCION_SUGERIDA.auditoriaDias : RETENCION_SUGERIDA.idempotenciaDias
  const minimo = esAuditoria ? RETENCION_MINIMA.auditoriaDias : RETENCION_MINIMA.idempotenciaDias

  const crudo = env[nombre]
  if (crudo === undefined || crudo === "") return sugerido

  const valor = Number(crudo)
  if (!Number.isInteger(valor) || valor < minimo) {
    // Sin imprimir el valor: viene de la configuración del despliegue.
    console.warn(`[agentes] ${nombre} no es un entero válido o está por debajo del mínimo (${minimo} días); se usan ${sugerido}.`)
    return sugerido
  }
  return valor
}

/** La fecha a partir de la cual se borra: todo lo anterior se va. */
export function corteDeRetencion(dias: number, ahora = new Date()) {
  return new Date(ahora.getTime() - dias * 24 * 60 * 60 * 1000)
}
