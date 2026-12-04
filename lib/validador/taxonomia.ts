import type { ComponenteValidado } from "@/lib/validador/resultado"

/**
 * La taxonomía de conciliación de Estocolmo, agrupada por lo que significa.
 * La usan la página del dueño (con su propio lenguaje) y el tablero del
 * admin (con los conteos): una sola fuente para que no diverjan.
 */
export type GrupoConciliacion = "coinciden" | "punto_ciego" | "puertas_adentro" | "en_orden" | "sin_info"

export function grupoDe(c: ComponenteValidado): GrupoConciliacion {
  switch (c.estado) {
    case "sano":
      return "en_orden"
    case "confirmado":
    case "eco":
    case "contradiccion":
    case "discrepancia_de_grado":
      return "coinciden"
    case "solo_externo":
      return "punto_ciego"
    case "solo_interno_observable":
    case "solo_interno_no_observable":
      return "puertas_adentro"
    case "no_observado":
    case "hueco":
    case "descartado":
      return "sin_info"
    default:
      // Un estado nuevo de Estocolmo aparece donde no se pierde, no donde estorba.
      return "coinciden"
  }
}

export function conteosPorGrupo(componentes: ComponenteValidado[]): Record<GrupoConciliacion, number> {
  const c: Record<GrupoConciliacion, number> = { coinciden: 0, punto_ciego: 0, puertas_adentro: 0, en_orden: 0, sin_info: 0 }
  for (const comp of componentes) c[grupoDe(comp)] += 1
  return c
}

/** Etiqueta y color por estado de una Validacion, para admin (pills). */
export const ESTADO_VALIDACION: Record<string, { label: string; cls: string }> = {
  pendiente: { label: "Pendiente de envío", cls: "bg-muted text-muted-foreground" },
  enviada: { label: "Esperando a Estocolmo", cls: "bg-blue-100 text-blue-800" },
  en_espera: { label: "Estocolmo en espera", cls: "bg-amber-100 text-amber-800" },
  recibida: { label: "Esperando tu aprobación", cls: "bg-amber-100 text-amber-800" },
  publicada: { label: "Publicada", cls: "bg-emerald-100 text-emerald-800" },
  rechazada: { label: "Rechazada", cls: "bg-rose-100 text-rose-800" },
  fallida: { label: "El envío falló", cls: "bg-rose-100 text-rose-800" },
}

export function estadoValidacion(estado: string): { label: string; cls: string } {
  return ESTADO_VALIDACION[estado] ?? { label: estado, cls: "bg-muted text-muted-foreground" }
}
