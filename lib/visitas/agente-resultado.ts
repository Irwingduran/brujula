import { z } from "zod"
import { VISITA_ITEMS, VISITA_MENSAJE } from "@/lib/visitas/items"

/**
 * Resultado que devuelve el agente (docs/AGENTE_VISITA_EXTERNA.md, sección 2)
 * y las reglas con las que Brújula lo depura antes de guardarlo. Las reglas
 * no dependen de que el agente las cumpla: criterio sin evidencia se descarta,
 * índice inválido se descarta, `c_stand` se ignora, lo omitido es "no revisado".
 */

const url = z.string().trim().max(2000).refine((v) => /^https?:\/\//i.test(v), "debe ser una URL http(s)")

const EvidenciaSchema = z.object({
  url: url.nullish(),
  captura: z.string().trim().max(2000).nullish(),
  nota: z.string().trim().max(2000).nullish(),
})

const CriterioSchema = z.object({
  opcion: z.number().int().min(0).max(20),
  evidencia: EvidenciaSchema.nullish(),
})

export const NegocioEncontradoSchema = z.object({
  nombre: z.string().trim().min(1).max(200),
  maps_url: url.nullish(),
  direccion: z.string().trim().max(300).nullish(),
  confianza: z.enum(["alta", "media", "baja"]),
  municipio: z.string().trim().max(120).nullish(),
  colonia: z.string().trim().max(120).nullish(),
  telefonos: z.array(z.string().trim().max(40)).max(10).optional(),
  tienda_terceros: z.array(z.string().trim().max(80)).max(20).optional(),
})

export const ResultadoAgenteSchema = z.object({
  estado: z.enum(["lista", "fallida"]),
  duracion_s: z.number().int().min(0).max(86_400).nullish(),
  negocio_encontrado: NegocioEncontradoSchema.nullish(),
  criterios: z.record(z.string(), CriterioSchema).default({}),
  competidor: z.string().trim().max(200).nullish(),
  mensaje: z.string().trim().max(40).nullish(),
  notas: z.string().trim().max(5000).default(""),
  errores: z.array(z.string().trim().max(500)).max(50).default([]),
})
export type ResultadoAgente = z.infer<typeof ResultadoAgenteSchema>

export interface CapturaSubida {
  criterio: string | null
  url: string
  nombre: string
  bytes: number
  subida_at: string
}

export interface EvidenciaCriterio {
  url: string
  captura: string | null
  nota: string | null
}

export interface ResultadoDepurado {
  criterios: Record<string, number>
  evidencia: Record<string, EvidenciaCriterio>
  descartados: { id: string; motivo: string }[]
  mensaje: string
}

const ITEMS = new Map(VISITA_ITEMS.map((item) => [item.id, item]))
const MENSAJES = new Set<string>(VISITA_MENSAJE.map((m) => m.label))
const MENSAJE_NO_PROBADO = "No probado"

function esUrl(v: unknown): v is string {
  return typeof v === "string" && /^https?:\/\//i.test(v)
}

/** Casa `captura` (URL o nombre de archivo) con lo que el agente subió a Brújula. */
function resolverCaptura(id: string, captura: string | null | undefined, subidas: CapturaSubida[]): string | null {
  if (esUrl(captura)) return captura
  const nombre = (captura ?? "").trim()
  const porNombre = nombre ? subidas.find((c) => c.nombre === nombre) : undefined
  const porCriterio = subidas.find((c) => c.criterio === id)
  return porNombre?.url ?? porCriterio?.url ?? null
}

export function depurarResultado(r: ResultadoAgente, subidas: CapturaSubida[] = []): ResultadoDepurado {
  const criterios: Record<string, number> = {}
  const evidencia: Record<string, EvidenciaCriterio> = {}
  const descartados: { id: string; motivo: string }[] = []

  for (const [id, c] of Object.entries(r.criterios)) {
    if (id === "c_stand") continue
    const item = ITEMS.get(id)
    if (!item) {
      descartados.push({ id, motivo: "criterio desconocido" })
      continue
    }
    if (!item.opciones[c.opcion]) {
      descartados.push({ id, motivo: `opción ${c.opcion} no existe (0–${item.opciones.length - 1})` })
      continue
    }
    if (!esUrl(c.evidencia?.url)) {
      descartados.push({ id, motivo: "sin evidencia (url)" })
      continue
    }
    criterios[id] = c.opcion
    evidencia[id] = {
      url: c.evidencia.url,
      captura: resolverCaptura(id, c.evidencia.captura, subidas),
      nota: c.evidencia.nota?.trim() || null,
    }
  }

  const mensaje = r.mensaje && MENSAJES.has(r.mensaje) ? r.mensaje : MENSAJE_NO_PROBADO
  return { criterios, evidencia, descartados, mensaje }
}
