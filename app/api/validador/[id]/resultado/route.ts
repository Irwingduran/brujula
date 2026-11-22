import { NextResponse } from "next/server"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { autorizarValidador } from "@/lib/validador/auth"
import { LIMITE_BYTES, ResultadoValidadorSchema, esResultadoFinal } from "@/lib/validador/resultado"

export const runtime = "nodejs"

// POST /api/validador/{id}/resultado — camino de regreso del agente validador.
// Guarda el cuerpo tal cual en resultado_raw y aparte lo validado. El
// resultado queda como LECTURA PARALELA: la validación pasa a `recibida` y no
// toca el resultado público ni el diagnóstico del lead hasta que alguien la
// apruebe a mano (revisado_at).
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!autorizarValidador(request)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }
  const { id } = await params

  const crudo = await request.text()
  if (crudo.length > LIMITE_BYTES) {
    return NextResponse.json({ error: `Cuerpo demasiado grande (máximo ${LIMITE_BYTES} bytes)` }, { status: 413 })
  }
  let body: unknown
  try {
    body = JSON.parse(crudo)
  } catch {
    return NextResponse.json({ error: "Cuerpo inválido" }, { status: 422 })
  }
  const parsed = ResultadoValidadorSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Resultado inválido", detalles: parsed.error.issues.slice(0, 20) }, { status: 422 })
  }

  const validacion = await prisma.validacion.findUnique({
    where: { id },
    select: { id: true, estado: true, recibido_at: true },
  })
  if (!validacion) {
    return NextResponse.json({ error: "Validación desconocida" }, { status: 404 })
  }
  if (validacion.recibido_at) {
    return NextResponse.json(
      { error: "La validación ya tenía resultado; se conserva el primero", estado: validacion.estado },
      { status: 409 },
    )
  }

  const r = parsed.data

  // «En espera» no es un resultado: queda como traza (crudo y errores) sin
  // recibido_at, así el resultado real de después entra sin chocar con el 409.
  // Varios en_espera seguidos se van pisando entre sí: sólo importa el último.
  if (!esResultadoFinal(r)) {
    await prisma.validacion.update({
      where: { id },
      data: {
        estado: "en_espera",
        resultado_raw: body as Prisma.InputJsonValue,
        errores: r.errores ?? [],
      },
    })
    console.info(`[validador] en_espera ${id}: versión ${r.version}`)
    return NextResponse.json({ ok: true, estado: "en_espera", revision_pendiente: false })
  }

  await prisma.validacion.update({
    where: { id },
    data: {
      estado: "recibida",
      recibido_at: new Date(),
      duracion_s: r.duracion_s ?? null,
      resultado_raw: body as Prisma.InputJsonValue,
      resultado: body as Prisma.InputJsonValue,
      errores: r.errores ?? [],
    },
  })

  console.info(`[validador] resultado ${id}: versión ${r.version}, ${r.errores?.length ?? 0} errores`)

  return NextResponse.json({ ok: true, estado: "recibida", revision_pendiente: true })
}
