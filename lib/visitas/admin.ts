import type { PresenciaTono } from "@/lib/presencia/veredicto"

/** Etiquetas y colores compartidos por las pantallas de /admin/visitas. */

export const ESTADO_LABEL: Record<string, string> = {
  pendiente: "Pendiente",
  en_curso: "En curso",
  lista: "Lista para revisar",
  fallida: "Fallida",
  aprobada: "Aprobada",
  rechazada: "Rechazada",
}

export const ESTADO_PILL: Record<string, string> = {
  pendiente: "bg-slate-100 text-slate-700",
  en_curso: "bg-sky-100 text-sky-800",
  lista: "bg-amber-100 text-amber-800",
  fallida: "bg-rose-100 text-rose-800",
  aprobada: "bg-emerald-100 text-emerald-800",
  rechazada: "bg-slate-200 text-slate-600",
}

export const CONFIANZA_PILL: Record<string, string> = {
  alta: "bg-emerald-100 text-emerald-800",
  media: "bg-amber-100 text-amber-800",
  baja: "bg-rose-100 text-rose-800",
}

export const TONO_TEXTO: Record<PresenciaTono | "", string> = {
  bad: "text-rose-700",
  mid: "text-amber-700",
  good: "text-emerald-700",
  "": "text-muted-foreground",
}

export const EJE_VISITA_LABEL: Record<string, string> = {
  enc: "¿Te encuentran?",
  web: "¿Te entienden?",
  red: "¿Estás vivo? (redes y anuncios)",
  msg: "WhatsApp",
  coh: "Coherencia",
}

export const VEREDICTO_PILL: Record<string, string> = {
  invisible: "bg-rose-100 text-rose-800",
  dificil: "bg-amber-100 text-amber-800",
  pero: "bg-amber-100 text-amber-800",
  bien: "bg-emerald-100 text-emerald-800",
}

const TZ = "America/Monterrey"

export function fechaHora(d: Date | null | undefined): string {
  if (!d) return "—"
  return d.toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ })
}

export function duracion(s: number | null | undefined): string {
  if (s == null) return "—"
  if (s < 60) return `${s} s`
  return `${Math.floor(s / 60)} min ${s % 60} s`
}
