import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/auth/require-admin"
import { resolverContexto, type DiagnosticoParcial } from "@/lib/rag/review-context"

const PAGE_SIZE = 20

interface ChunkRow {
  id: string
  contenido: string
  industria: string
  segmento: string | null
  tipo: string
  leadId: string | null
  creadoEn: Date
}

// GET /api/admin/knowledge/review — Solo admin: cola de revisión con el
// contexto del diagnóstico que originó cada chunk.
export async function GET(request: Request) {
  const denied = await requireAdmin()
  if (denied) return denied

  try {
    const { searchParams } = new URL(request.url)
    const page = Math.max(1, parseInt(searchParams.get("page") || "1"))
    const offset = (page - 1) * PAGE_SIZE

    const [chunks, countResult] = await Promise.all([
      prisma.$queryRawUnsafe<ChunkRow[]>(
        `SELECT "id", "contenido", "industria", "segmento", "tipo", "leadId", "creadoEn"
         FROM "KnowledgeChunk"
         WHERE "fuente" = 'auto_generado' AND "revisadoEn" IS NULL
         ORDER BY "creadoEn" DESC
         LIMIT $1 OFFSET $2`,
        PAGE_SIZE,
        offset,
      ),
      prisma.$queryRawUnsafe<{ total: bigint }[]>(
        `SELECT COUNT(*) as total FROM "KnowledgeChunk"
         WHERE "fuente" = 'auto_generado' AND "revisadoEn" IS NULL`,
      ),
    ])

    // Un solo query para todos los leads de la página; varios chunks suelen
    // venir del mismo diagnóstico.
    const leadIds = [...new Set(chunks.map((c) => c.leadId).filter((id): id is string => !!id))]
    const leads = leadIds.length
      ? await prisma.lead.findMany({
          where: { id: { in: leadIds } },
          // Sin nombre ni correo a propósito: esta pantalla juzga contenido
          // anonimizado, no al prospecto. Para eso está el enlace al lead.
          select: { id: true, diagnostico_v2: true, feedback_diagnostico: true },
        })
      : []
    const porLead = new Map(leads.map((lead) => [lead.id, lead]))

    return NextResponse.json({
      chunks: chunks.map((chunk) => {
        const lead = chunk.leadId ? porLead.get(chunk.leadId) : undefined
        const diagnostico = (lead?.diagnostico_v2 as DiagnosticoParcial | null) ?? null
        return {
          id: chunk.id,
          contenido: chunk.contenido,
          tipo: chunk.tipo,
          industria: chunk.industria,
          leadId: chunk.leadId,
          creadoEn: chunk.creadoEn.toISOString(),
          feedback: lead?.feedback_diagnostico ?? null,
          contexto: resolverContexto(chunk, diagnostico),
        }
      }),
      total: Number(countResult[0]?.total ?? 0),
      page,
      pageSize: PAGE_SIZE,
    })
  } catch (error) {
    console.error("Error al cargar la cola de revisión:", error)
    return NextResponse.json({ error: "Error al cargar la cola de revisión" }, { status: 500 })
  }
}
