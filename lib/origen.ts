import { z } from "zod"

/**
 * Atribución del lead: con qué URL llegó al wizard.
 *
 *   /diagnostico?cupon=CODIGO&v=A7K2Q&ref=landing
 *
 * `cupon` canjea un beneficio visible en el resultado (ver CUPONES; el campo
 * del paso 1 también lo acepta escrito a mano), `v` es el código de una
 * tarjeta de visita a mano (sólo para cruzar con esa visita), `ref` es una
 * referencia libre sin beneficio.
 * `qa=1` marca la sesión como prueba: no encarga la visita por fuera al
 * agente (docs/AGENTE_VISITA_EXTERNA.md) y no llega al Lead.
 * Se captura al entrar a cualquier página (OrigenCapture), se guarda en
 * localStorage para sobrevivir recargas y se envía al crear el lead.
 */

export type Cupon = {
  codigo: string
  origen: string
  campana: string
  /** Lo que se le promete al prospecto; se muestra en el resultado. */
  beneficio: string
  /** Detalle corto debajo del beneficio. */
  detalle: string
  /** ISO date; después de esta fecha el cupón se guarda pero no se muestra. */
  vigenteHasta: string
}

// Cupones que existieron. Uno vencido se sigue reconociendo para etiquetar a
// los leads que llegaron con él, pero ya no se muestra ni se canjea.
export const CUPONES: Record<string, Cupon> = {
  EXPOPYME: {
    codigo: "EXPOPYME",
    origen: "expo_pyme_2026",
    campana: "Expo PyME Monterrey 2026",
    beneficio: "Sesión de 30 minutos para revisar tu diagnóstico contigo, sin costo.",
    detalle: "Te lo ganaste en Expo PyME. Agenda la sesión desde aquí y la revisamos punto por punto.",
    vigenteHasta: "2026-10-31",
  },
}

export const ORIGEN_STORAGE_KEY = "brujula_origen"

const CODE = /^[A-Z0-9_-]{2,32}$/

export const OrigenSchema = z.object({
  cupon: z.string().trim().toUpperCase().regex(CODE).optional(),
  visita: z.string().trim().toUpperCase().regex(CODE).optional(),
  ref: z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{2,32}$/).optional(),
  qa: z.literal(true).optional(),
}).strict()

export type Origen = z.infer<typeof OrigenSchema>

const ORIGEN_KEYS = ["cupon", "visita", "ref", "qa"] as const

/** Cupón vigente y conocido, o null. */
export function getCuponActivo(codigo: string | null | undefined, now = new Date()): Cupon | null {
  if (!codigo) return null
  const cupon = CUPONES[codigo.toUpperCase()]
  if (!cupon) return null
  return now <= new Date(`${cupon.vigenteHasta}T23:59:59-06:00`) ? cupon : null
}

/** Campos de atribución del Lead a partir de lo capturado en la URL. */
export function leadOrigenFields(origen: Origen | null | undefined) {
  if (!origen) return {}
  const cupon = origen.cupon ? CUPONES[origen.cupon] : null
  return {
    origen: cupon?.origen ?? origen.ref ?? (origen.visita ? "tarjeta_visita" : undefined),
    cupon: origen.cupon,
    visita_codigo: origen.visita,
  }
}

/** Lee los parámetros de atribución de una URL. Devuelve null si no trae ninguno. */
export function parseOrigenFromSearch(search: string): Origen | null {
  const params = new URLSearchParams(search)
  const raw = {
    cupon: params.get("cupon") ?? undefined,
    visita: params.get("v") ?? undefined,
    ref: params.get("ref") ?? undefined,
    qa: params.get("qa") === "1" ? (true as const) : undefined,
  }
  const parsed = OrigenSchema.safeParse(raw)
  if (!parsed.success) {
    // Un parámetro malformado no debe tirar los demás.
    const clean: Origen = {}
    for (const key of ORIGEN_KEYS) {
      const one = OrigenSchema.safeParse({ [key]: raw[key] })
      if (one.success && one.data[key]) (clean as Record<string, unknown>)[key] = one.data[key]
    }
    return Object.keys(clean).length ? clean : null
  }
  return compact(parsed.data)
}

/** Quita claves `undefined` (zod las conserva) y devuelve null si no queda nada. */
function compact(origen: Origen): Origen | null {
  const clean: Origen = {}
  for (const key of ORIGEN_KEYS) {
    if (origen[key]) (clean as Record<string, unknown>)[key] = origen[key]
  }
  return Object.keys(clean).length ? clean : null
}

// --- Sólo cliente ---

export function saveOrigen(origen: Origen): void {
  try {
    const previous = loadOrigen() ?? {}
    localStorage.setItem(ORIGEN_STORAGE_KEY, JSON.stringify({ ...previous, ...origen, capturado: new Date().toISOString() }))
  } catch {}
}

export function loadOrigen(): Origen | null {
  try {
    const raw = localStorage.getItem(ORIGEN_STORAGE_KEY)
    if (!raw) return null
    const { capturado: _capturado, ...rest } = JSON.parse(raw) as Origen & { capturado?: string }
    const parsed = OrigenSchema.safeParse(rest)
    return parsed.success ? compact(parsed.data) : null
  } catch {
    return null
  }
}

/**
 * Fija o quita el cupón escrito a mano en el formulario, conservando el resto
 * de la atribución (tarjeta de visita, ref). El campo manda sobre la URL:
 * si el usuario lo borra, ya no se canjea.
 */
export function setCuponOrigen(codigo: string | null): void {
  try {
    const { cupon: _cupon, ...rest } = loadOrigen() ?? {}
    const next: Origen = codigo ? { ...rest, cupon: codigo } : rest
    if (!Object.keys(next).length) {
      localStorage.removeItem(ORIGEN_STORAGE_KEY)
      return
    }
    localStorage.setItem(ORIGEN_STORAGE_KEY, JSON.stringify({ ...next, capturado: new Date().toISOString() }))
  } catch {}
}

export function clearOrigen(): void {
  try {
    localStorage.removeItem(ORIGEN_STORAGE_KEY)
  } catch {}
}
