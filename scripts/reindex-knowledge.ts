/**
 * Reindexa los Knowledge Packs y los catálogos genéricos en KnowledgeChunk
 * con sus embeddings. Reemplaza sólo lo que este mismo script genera
 * (ver FUENTES_GESTIONADAS): lo auto-generado y lo capturado a mano se
 * conserva, así que correrlo no borra la cola de revisión.
 *
 * Uso: npx tsx scripts/reindex-knowledge.ts --dry-run
 *      npx tsx scripts/reindex-knowledge.ts
 *
 * Cuesta un embedding por chunk (hoy ~390), así que no es gratis repetirlo.
 */
import { PrismaClient } from "@prisma/client"
import { embed, embedBatch, toPgVectorLiteral } from "../lib/rag/embeddings"
import {
  getAllKnowledgePacks,
  getIndustryBenchmarks,
  type KnowledgeSymptom,
  type KnowledgeAction,
} from "../lib/diagnostico/knowledge"
import { SYMPTOMS_CATALOG } from "../lib/diagnostico/symptoms-catalog"
import { ACTIONS_CATALOG } from "../lib/diagnostico/actions-catalog"

const prisma = new PrismaClient()

const BATCH_SIZE = 20

interface ChunkCandidato {
  contenido: string
  industria: string
  segmento: string | null
  tipo: string
  fuente: "fallback" | "knowledge_pack" | "generico"
}

function construirCandidatosDesdePacks(): ChunkCandidato[] {
  const candidatos: ChunkCandidato[] = []
  const packs = getAllKnowledgePacks()

  for (const [industria, pack] of Object.entries(packs)) {
    for (const s of pack.symptoms) {
      candidatos.push({
        contenido: `${s.nombre}. ${s.descripcion}`,
        industria,
        segmento: null,
        tipo: "sintoma",
        fuente: "knowledge_pack",
      })
    }

    for (const a of pack.actions) {
      candidatos.push({
        contenido: `${a.titulo}. ${a.descripcion}`,
        industria,
        segmento: null,
        tipo: "accion",
        fuente: "knowledge_pack",
      })
    }

    for (const b of pack.benchmarks) {
      candidatos.push({
        contenido: `${b.metrica}: ${b.valor}. ${b.descripcion}`,
        industria,
        segmento: null,
        tipo: "benchmark",
        fuente: "knowledge_pack",
      })
    }

    if (pack.promptGuidance) {
      candidatos.push({
        contenido: pack.promptGuidance,
        industria,
        segmento: null,
        tipo: "pregunta_guia",
        fuente: "knowledge_pack",
      })
    }
  }

  return candidatos
}

function construirCandidatosGenericos(): ChunkCandidato[] {
  const candidatos: ChunkCandidato[] = []

  for (const s of SYMPTOMS_CATALOG) {
    const contenido = `${s.nombre}. ${s.descripcion}`
    for (const segmento of s.segmentosAplica) {
      candidatos.push({
        contenido,
        industria: "generico",
        segmento,
        tipo: "sintoma",
        fuente: "generico",
      })
    }
  }

  for (const a of ACTIONS_CATALOG) {
    const contenido = `${a.titulo}. ${a.descripcion}`
    for (const segmento of a.segmentosAplica) {
      candidatos.push({
        contenido,
        industria: "generico",
        segmento,
        tipo: "accion",
        fuente: "generico",
      })
    }
  }

  return candidatos
}

async function insertarChunksBatch(candidatos: ChunkCandidato[]) {
  const textos = candidatos.map((c) => c.contenido)
  const vectors = await embedBatch(textos)

  for (let i = 0; i < candidatos.length; i++) {
    const c = candidatos[i]
    const literal = toPgVectorLiteral(vectors[i])

    await prisma.$executeRawUnsafe(
      `INSERT INTO "KnowledgeChunk"
        ("id", "contenido", "embedding", "industria", "segmento", "tipo", "fuente", "activo")
       VALUES
        (gen_random_uuid()::text, $1, $2::vector, $3, $4, $5, $6, true)`,
      c.contenido,
      literal,
      c.industria,
      c.segmento,
      c.tipo,
      c.fuente
    )
  }
}

/**
 * Fuentes que este script genera y, por lo tanto, puede reemplazar. Todo lo
 * demás —auto_generado (la cola de revisión) y manual (lo que capturó una
 * persona)— es trabajo que el script no sabe reconstruir: no se toca.
 */
const FUENTES_GESTIONADAS = ["knowledge_pack", "generico", "fallback"]

async function main() {
  const dryRun = process.argv.includes("--dry-run")

  const packs = construirCandidatosDesdePacks()
  const genericos = construirCandidatosGenericos()
  const todos = [...packs, ...genericos]

  console.log(`Total candidatos: ${todos.length} (${packs.length} de packs, ${genericos.length} genéricos)`)

  const porFuente = await prisma.$queryRawUnsafe<{ fuente: string; total: bigint }[]>(
    `SELECT fuente, COUNT(*) as total FROM "KnowledgeChunk" GROUP BY fuente ORDER BY fuente`
  )
  console.log("\nChunks existentes en DB:")
  let aBorrar = 0
  let aConservar = 0
  for (const f of porFuente) {
    const gestionada = FUENTES_GESTIONADAS.includes(f.fuente)
    console.log(`  ${f.fuente}: ${f.total}${gestionada ? " (se reemplaza)" : " (SE CONSERVA)"}`)
    if (gestionada) aBorrar += Number(f.total)
    else aConservar += Number(f.total)
  }
  console.log(`\nSe reemplazan ${aBorrar} chunks; se conservan ${aConservar} (curados o en cola de revisión).`)

  if (dryRun) {
    console.log("\n--dry-run: no se escribió nada.")
    await prisma.$disconnect()
    return
  }

  if (aBorrar > 0) {
    // Antes esto era `DELETE FROM "KnowledgeChunk"` sin filtro: se llevaba
    // por delante la cola de revisión completa y los chunks aprobados a mano.
    await prisma.$executeRawUnsafe(
      `DELETE FROM "KnowledgeChunk" WHERE fuente = ANY($1)`,
      FUENTES_GESTIONADAS
    )
  }

  let ok = 0
  let fallidos = 0

  for (let i = 0; i < todos.length; i += BATCH_SIZE) {
    const batch = todos.slice(i, i + BATCH_SIZE)
    try {
      await insertarChunksBatch(batch)
      ok += batch.length
      console.log(`  Procesados ${ok}/${todos.length}...`)
    } catch (err) {
      fallidos += batch.length
      console.error(`Error en batch ${i}-${i + batch.length}:`, err)
    }
  }

  console.log(`\nListo. ${ok} chunks insertados, ${fallidos} fallidos.`)
  await prisma.$disconnect()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
