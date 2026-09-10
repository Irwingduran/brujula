import { z } from "zod"

/**
 * Lectura del CSV que exporta brujula-expo/visita.html ("Exportar CSV").
 * Formato: BOM opcional, encabezado, campos entre comillas dobles con las
 * comillas internas duplicadas, saltos de línea dentro de los campos.
 * Sin dependencias: es el único CSV que entra al sistema.
 */

export function parseCsv(text: string): Record<string, string>[] {
  const src = text.replace(/^﻿/, "")
  const rows: string[][] = []
  let row: string[] = []
  let field = ""
  let quoted = false

  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') { field += '"'; i++ }
        else quoted = false
      } else field += c
      continue
    }
    if (c === '"') { quoted = true; continue }
    if (c === ",") { row.push(field); field = ""; continue }
    if (c === "\r") continue
    if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; continue }
    field += c
  }
  if (field.length || row.length) { row.push(field); rows.push(row) }

  const [header, ...body] = rows
  if (!header) return []
  const keys = header.map((k) => k.trim())
  return body
    .filter((r) => r.some((v) => v.trim() !== ""))
    .map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i] ?? ""])))
}

const texto = z.string().trim()
const opcional = texto.transform((v) => (v === "" ? null : v))
const porcentaje = texto.transform((v) => Number(v)).pipe(z.number().int().min(0).max(100))
const lista = (sep: string) => texto.transform((v) => v.split(sep).map((s) => s.trim()).filter(Boolean))

/** Una fila del CSV ya tipada. Coincide con el objeto `visita` de saveLead() en visita.html. */
export const VisitaCsvRowSchema = z.object({
  id: texto.min(1),
  fecha: texto.transform((v) => new Date(v)).pipe(z.date()),
  link: opcional,
  sintomas: lista("|"),
  negocio: texto.min(1),
  stand: opcional,
  vende: opcional,
  ciudad: opcional,
  giro: opcional,
  url: opcional,
  red: opcional,
  competidor: opcional,
  veredicto: z.enum(["invisible", "dificil", "pero", "bien"]),
  veredicto_titulo: texto.min(1),
  enc: porcentaje,
  web: porcentaje,
  red_pct: porcentaje,
  mensaje: opcional,
  envio: opcional,
  criterios: texto.transform((v, ctx) => {
    try {
      return z.record(z.number().int().min(0)).parse(JSON.parse(v || "{}"))
    } catch {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "criterios no es JSON válido" })
      return z.NEVER
    }
  }),
  evidencia: texto,
  hallazgos: lista(" | "),
})

export type VisitaCsvRow = z.infer<typeof VisitaCsvRowSchema>

export interface VisitaCsvResultado {
  visitas: VisitaCsvRow[]
  errores: { fila: number; negocio: string; error: string }[]
}

export function parseVisitasCsv(text: string): VisitaCsvResultado {
  const visitas: VisitaCsvRow[] = []
  const errores: VisitaCsvResultado["errores"] = []
  parseCsv(text).forEach((raw, i) => {
    const parsed = VisitaCsvRowSchema.safeParse(raw)
    if (parsed.success) visitas.push(parsed.data)
    else errores.push({
      fila: i + 2,
      negocio: raw.negocio ?? "",
      error: parsed.error.issues.map((e) => `${e.path.join(".")}: ${e.message}`).join("; "),
    })
  })
  return { visitas, errores }
}

/** Dominio comparable: sin protocolo, sin www, sin ruta, en minúsculas. */
export function hostDe(value: string | null | undefined): string | null {
  if (!value) return null
  const limpio = value.trim().toLowerCase()
  if (!limpio) return null
  try {
    const host = new URL(limpio.includes("://") ? limpio : `https://${limpio}`).hostname
    return host.replace(/^www\./, "") || null
  } catch {
    return null
  }
}

/** Lo que imprime la tarjeta y llega como ?v= (visitCode en visita.html). */
export function codigoCorto(codigo: string): string {
  return codigo.slice(-5).toUpperCase()
}
