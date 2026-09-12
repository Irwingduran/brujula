/**
 * La redacción trae la urgencia de cada paso como texto libre
 * ("inmediata / corto / largo"); el dueño la lee como Primero / Después /
 * Más adelante, igual en el resultado y en el correo.
 */
export type Horizonte = "primero" | "despues" | "luego"

export const HORIZONTE_LABEL: Record<Horizonte, string> = {
  primero: "Primero",
  despues: "Después",
  luego: "Más adelante",
}

export function horizonteDe(urgencia: string, index: number): Horizonte {
  const u = urgencia.toLowerCase()
  if (u.includes("inmediat") || u.includes("ahora")) return "primero"
  if (u.includes("corto") || u.includes("despu")) return "despues"
  if (u.includes("largo") || u.includes("luego")) return "luego"
  return index === 0 ? "primero" : index === 1 ? "despues" : "luego"
}
