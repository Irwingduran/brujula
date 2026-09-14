import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/auth/require-admin"

export async function GET() {
  const denied = await requireAdmin()
  if (denied) return denied

  try {
    const [porIndustria, porTipo, porFuente, total, pendientes] = await Promise.all([
      prisma.$queryRawUnsafe<{ industria: string; total: bigint }[]>(
        `SELECT industria, COUNT(*) as total FROM "KnowledgeChunk" WHERE activo = true GROUP BY industria ORDER BY industria`
      ),
      prisma.$queryRawUnsafe<{ tipo: string; total: bigint }[]>(
        `SELECT tipo, COUNT(*) as total FROM "KnowledgeChunk" WHERE activo = true GROUP BY tipo ORDER BY tipo`
      ),
      prisma.$queryRawUnsafe<{ fuente: string; total: bigint }[]>(
        `SELECT fuente, COUNT(*) as total FROM "KnowledgeChunk" WHERE activo = true GROUP BY fuente ORDER BY fuente`
      ),
      prisma.$queryRawUnsafe<{ total: bigint }[]>(
        `SELECT COUNT(*) as total FROM "KnowledgeChunk" WHERE activo = true`
      ),
      // Pendiente = nadie lo ha juzgado todavía (revisadoEn IS NULL). Antes
      // contaba activo = true, que son justo los ya aprobados: la tarjeta
      // marcaba 0 con 241 esperando en la cola.
      prisma.$queryRawUnsafe<{ total: bigint }[]>(
        `SELECT COUNT(*) as total FROM "KnowledgeChunk" WHERE fuente = 'auto_generado' AND "revisadoEn" IS NULL`
      ),
    ])

    return NextResponse.json({
      total: Number(total[0]?.total ?? 0),
      pendientesRevision: Number(pendientes[0]?.total ?? 0),
      porIndustria: porIndustria.map((r) => ({ industria: r.industria, total: Number(r.total) })),
      porTipo: porTipo.map((r) => ({ tipo: r.tipo, total: Number(r.total) })),
      porFuente: porFuente.map((r) => ({ fuente: r.fuente, total: Number(r.total) })),
    })
  } catch (error) {
    console.error("Error fetching coverage:", error)
    return NextResponse.json({ error: "Error al obtener cobertura" }, { status: 500 })
  }
}
