import type { KnowledgePack } from "./types"
import { SERVICIOS_PROFESIONALES_PACK } from "./servicios-profesionales"
import { RETAIL_PACK } from "./retail"
import { RESTAURANTE_PACK } from "./restaurante"
import { SALUD_PACK } from "./salud"
import { INMOBILIARIA_PACK } from "./inmobiliaria"
import { LOGISTICA_PACK } from "./logistica"
import { TECNOLOGIA_PACK } from "./tecnologia"
import { MANUFACTURA_PACK } from "./manufactura"
import { EDUCACION_PACK } from "./educacion"

const KNOWLEDGE_PACKS: Record<string, KnowledgePack> = {
  servicios_profesionales: SERVICIOS_PROFESIONALES_PACK,
  retail: RETAIL_PACK,
  restaurante: RESTAURANTE_PACK,
  salud: SALUD_PACK,
  inmobiliaria: INMOBILIARIA_PACK,
  logistica: LOGISTICA_PACK,
  tecnologia: TECNOLOGIA_PACK,
  manufactura: MANUFACTURA_PACK,
  educacion: EDUCACION_PACK,
}

const MIN_CHUNKS_THRESHOLD = parseInt(process.env.RAG_MIN_CHUNKS || "5")

export function getKnowledgePack(industryCode: string): KnowledgePack | null {
  return KNOWLEDGE_PACKS[industryCode] ?? null
}

export function getAllKnowledgePacks(): Record<string, KnowledgePack> {
  return KNOWLEDGE_PACKS
}

export function getPromptGuidanceStatic(industryCode: string): string {
  return KNOWLEDGE_PACKS[industryCode]?.promptGuidance ?? ""
}

export function getSymptomsByIndustry(industryCode: string): KnowledgePack["symptoms"] {
  return KNOWLEDGE_PACKS[industryCode]?.symptoms ?? []
}

export function getActionsByIndustry(industryCode: string): KnowledgePack["actions"] {
  return KNOWLEDGE_PACKS[industryCode]?.actions ?? []
}

export function getIndustryBenchmarksStatic(industryCode: string): KnowledgePack["benchmarks"] {
  return KNOWLEDGE_PACKS[industryCode]?.benchmarks ?? []
}

export function getFallbackByIndustry(industryCode: string) {
  return KNOWLEDGE_PACKS[industryCode]?.fallbackDiagnosis ?? null
}

export function detectSubsector(
  industryCode: string,
  campos: { industria_otra?: string; dolores_principales: string[]; respuestas_branch?: Record<string, string> },
): string | null {
  const pack = KNOWLEDGE_PACKS[industryCode]
  if (!pack) return null

  const subsectors = pack.subsectors
  const textToCheck = [
    campos.industria_otra ?? "",
    ...campos.dolores_principales,
    ...Object.values(campos.respuestas_branch ?? {}),
  ]
    .join(" ")
    .toLowerCase()

  const subsectorKeys = Object.keys(subsectors)
  for (const key of subsectorKeys) {
    if (textToCheck.includes(key)) return key
  }

  return null
}

export async function getPromptGuidance(
  industryCode: string,
  contexto?: {
    query?: string
    segmento?: string | null
    etapa?: import("@/lib/rag").RetrievalConfigKey
    topK?: number
  }
): Promise<string> {
  const startTime = Date.now()
  try {
    const { retrieveKnowledgeChunks, formatAsPromptGuidance, RETRIEVAL_CONFIG } = await import("@/lib/rag")
    const query = contexto?.query ?? `Diagnóstico para negocio de industria ${industryCode}`
    const etapa = contexto?.etapa ?? "diagnostico"
    const configBase = RETRIEVAL_CONFIG[etapa]
    const config = {
      topK: contexto?.topK ?? configBase.topK,
      tipos: [...configBase.tipos] as string[],
    }

    const chunks = await retrieveKnowledgeChunks({
      query,
      industria: industryCode,
      segmento: contexto?.segmento ?? null,
      tipos: config.tipos,
      topK: config.topK,
    })

    const durationMs = Date.now() - startTime

    if (chunks.length < MIN_CHUNKS_THRESHOLD) {
      console.info(`[RAG] Cobertura insuficiente para industria=${industryCode} (${chunks.length}/${MIN_CHUNKS_THRESHOLD} chunks) — usando fallback estático`)
      const { recordRagMetric } = await import("@/lib/rag/metrics")
      recordRagMetric({ hit: false, industry: industryCode, chunksFound: chunks.length, durationMs })
      return getPromptGuidanceStatic(industryCode)
    }

    const { recordRagMetric } = await import("@/lib/rag/metrics")
    recordRagMetric({ hit: true, industry: industryCode, chunksFound: chunks.length, durationMs })
    console.info(`[RAG] ${chunks.length} chunks recuperados para industria=${industryCode} (${durationMs}ms)`)
    // Los chunks son ejemplos concretos (síntomas/acciones de leads reales);
    // la guía estática es la síntesis curada de la industria. Uno no
    // reemplaza al otro — antes el hit de RAG descartaba la guía curada.
    return formatAsPromptGuidance(chunks, {
      incluirPromptGuidance: true,
      promptGuidance: getPromptGuidanceStatic(industryCode),
    })
  } catch (error) {
    const durationMs = Date.now() - startTime
    console.warn(`[RAG] Error en retrieval para industria=${industryCode}, usando fallback estático:`, error)
    const { recordRagMetric } = await import("@/lib/rag/metrics")
    recordRagMetric({ hit: false, industry: industryCode, chunksFound: 0, durationMs })
    return getPromptGuidanceStatic(industryCode)
  }
}

export async function getIndustryBenchmarks(
  industryCode: string,
  contexto?: { query?: string; segmento?: string | null }
): Promise<KnowledgePack["benchmarks"]> {
  try {
    const { retrieveKnowledgeChunks } = await import("@/lib/rag")
    const query = contexto?.query ?? `Benchmarks de la industria ${industryCode}`
    const chunks = await retrieveKnowledgeChunks({
      query,
      industria: industryCode,
      segmento: contexto?.segmento ?? null,
      tipos: ["benchmark"],
      topK: 5,
    })

    if (chunks.length < MIN_CHUNKS_THRESHOLD) {
      console.info(`[RAG] Benchmarks: cobertura insuficiente para industria=${industryCode} (${chunks.length}/${MIN_CHUNKS_THRESHOLD}) — usando fallback estático`)
      return getIndustryBenchmarksStatic(industryCode)
    }

    return chunks.map((c) => {
      const match = c.contenido.match(/^(.+?):\s*(.+?)\.\s*(.+)$/)
      if (match) {
        return { metrica: match[1], valor: match[2], descripcion: match[3] }
      }
      return { metrica: "Benchmark", valor: "", descripcion: c.contenido }
    })
  } catch (error) {
    console.warn(`[RAG] Error en benchmarks para industria=${industryCode}, usando fallback estático:`, error)
    return getIndustryBenchmarksStatic(industryCode)
  }
}

export type { KnowledgePack, KnowledgeSymptom, KnowledgeAction, IndustryBenchmark } from "./types"
