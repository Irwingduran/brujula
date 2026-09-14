import { getPublicSymptomLabel } from "@/lib/diagnostico/symptoms-catalog"

/**
 * Umbral de similitud para dar por bueno el vínculo entre el chunk y la pieza
 * del diagnóstico que lo originó. El contenido guardado pasó por anonimizar(),
 * así que casi nunca coincide carácter por carácter con el original.
 */
export const UMBRAL_COINCIDENCIA = 0.6

export interface ChunkPendiente {
  contenido: string
  industria: string
  segmento: string | null
  tipo: string
}

/** Forma mínima que necesitamos de `Lead.diagnostico_v2`; los diagnósticos
 *  viejos no validan contra el esquema actual y aun así tienen contexto útil. */
export interface DiagnosticoParcial {
  clasificacion?: {
    industryLabel?: string
    industryCode?: string
    segmento?: string
    madurezDigital?: number
    perfilRiesgo?: string
  }
  sintomas?: { sintomaId?: string; score?: number; evidencia?: string; confidence?: string }[]
  redaccion?: {
    resumen?: string
    planDeAccion?: { paso?: string; descripcion?: string; urgencia?: string }[]
  }
}

export type Vinculo = "exacto" | "aproximado" | "no_encontrado"

export interface ContextoChunk {
  vinculo: Vinculo
  industriaLabel: string
  segmento: string | null
  madurezDigital: number | null
  perfilRiesgo: string | null
  sintomaId?: string | null
  sintomaLabel?: string | null
  severidad?: number | null
  confianza?: string | null
  paso?: string | null
  urgencia?: string | null
}

function normalizar(texto: string): string {
  return texto
    .replace(/\[(NEGOCIO|PERSONA|EMAIL|TELEFONO)\]/g, " ")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

/** Coeficiente de Dice sobre palabras: tolera lo que borró la anonimización. */
export function similitud(a: string, b: string): number {
  const tokensA = new Set(normalizar(a).split(" ").filter(Boolean))
  const tokensB = new Set(normalizar(b).split(" ").filter(Boolean))
  if (tokensA.size === 0 || tokensB.size === 0) return 0

  let comunes = 0
  for (const token of tokensA) {
    if (tokensB.has(token)) comunes++
  }
  return (2 * comunes) / (tokensA.size + tokensB.size)
}

function mejorCoincidencia<T>(
  contenido: string,
  candidatos: T[],
  textoDe: (candidato: T) => string,
): { item: T; score: number } | null {
  let mejor: { item: T; score: number } | null = null
  for (const candidato of candidatos) {
    const score = similitud(contenido, textoDe(candidato))
    if (!mejor || score > mejor.score) mejor = { item: candidato, score }
  }
  return mejor
}

function clasificarVinculo(score: number, contenido: string, original: string): Vinculo {
  if (normalizar(contenido) === normalizar(original)) return "exacto"
  return score >= UMBRAL_COINCIDENCIA ? "aproximado" : "no_encontrado"
}

/**
 * Reconstruye de dónde salió un chunk auto-generado. El chunk sólo guarda el
 * texto anonimizado (auto-improve.ts tira el sintomaId al extraer), así que
 * sin esto la cola de revisión pide aprobar una frase suelta sin manera de
 * juzgar si correspondía al síntoma que la originó.
 */
export function resolverContexto(
  chunk: ChunkPendiente,
  diagnostico: DiagnosticoParcial | null,
): ContextoChunk {
  const clasificacion = diagnostico?.clasificacion
  const base = {
    industriaLabel: clasificacion?.industryLabel ?? clasificacion?.industryCode ?? chunk.industria,
    segmento: clasificacion?.segmento ?? chunk.segmento,
    madurezDigital: clasificacion?.madurezDigital ?? null,
    perfilRiesgo: clasificacion?.perfilRiesgo ?? null,
  }

  if (!diagnostico) {
    return { ...base, vinculo: "no_encontrado" }
  }

  if (chunk.tipo === "sintoma") {
    const sintomas = diagnostico.sintomas ?? []
    const match = mejorCoincidencia(chunk.contenido, sintomas, (s) => s.evidencia ?? "")
    if (!match || match.score < UMBRAL_COINCIDENCIA) {
      return { ...base, vinculo: "no_encontrado" }
    }
    return {
      ...base,
      vinculo: clasificarVinculo(match.score, chunk.contenido, match.item.evidencia ?? ""),
      sintomaId: match.item.sintomaId ?? null,
      sintomaLabel: match.item.sintomaId ? getPublicSymptomLabel(match.item.sintomaId) : null,
      severidad: match.item.score ?? null,
      confianza: match.item.confidence ?? null,
    }
  }

  if (chunk.tipo === "accion") {
    const pasos = diagnostico.redaccion?.planDeAccion ?? []
    const match = mejorCoincidencia(chunk.contenido, pasos, (p) => `${p.paso ?? ""}: ${p.descripcion ?? ""}`)
    if (!match || match.score < UMBRAL_COINCIDENCIA) {
      return { ...base, vinculo: "no_encontrado" }
    }
    return {
      ...base,
      vinculo: clasificarVinculo(
        match.score,
        chunk.contenido,
        `${match.item.paso ?? ""}: ${match.item.descripcion ?? ""}`,
      ),
      paso: match.item.paso ?? null,
      urgencia: match.item.urgencia ?? null,
    }
  }

  if (chunk.tipo === "historia") {
    const resumen = diagnostico.redaccion?.resumen ?? ""
    const score = similitud(chunk.contenido, resumen)
    return {
      ...base,
      vinculo: score >= UMBRAL_COINCIDENCIA ? clasificarVinculo(score, chunk.contenido, resumen) : "no_encontrado",
    }
  }

  return { ...base, vinculo: "no_encontrado" }
}
