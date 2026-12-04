import { NextResponse } from "next/server"
import { requireAdmin } from "@/lib/auth/require-admin"
import { prisma } from "@/lib/prisma"
import { publicarValidacion, rechazarValidacion } from "@/lib/validador/publicar"

// POST /api/leads/[id]/validacion — Solo admin: el botón de aprobar (publicar)
// o rechazar el resultado del validador cuando la publicación está en modo
// manual. Sólo el admin pasa por aquí; Estocolmo nunca publica ni contacta.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin()
  if (denied) return denied

  const { id } = await params
  let body: { validacionId?: string; accion?: string; comentario?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Cuerpo inválido" }, { status: 422 })
  }
  const { validacionId, accion, comentario } = body
  if (!validacionId || (accion !== "publicar" && accion !== "rechazar")) {
    return NextResponse.json({ error: "Falta validacionId o la acción (publicar | rechazar)" }, { status: 422 })
  }

  // La validación debe colgar del lead de la URL: evita publicar la de otro negocio.
  const v = await prisma.validacion.findUnique({ where: { id: validacionId }, select: { lead_id: true } })
  if (!v || v.lead_id !== id) {
    return NextResponse.json({ error: "Esa validación no es de este lead" }, { status: 404 })
  }

  const r =
    accion === "publicar"
      ? await publicarValidacion(validacionId, comentario ?? "")
      : await rechazarValidacion(validacionId, comentario ?? "")
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 409 })
  return NextResponse.json({ ok: true })
}
