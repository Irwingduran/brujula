import { NextResponse } from "next/server"
import { requireAdmin } from "@/lib/auth/require-admin"
import { prisma } from "@/lib/prisma"
import { detalle } from "@/lib/comercial/store"
import { guardar } from "@/lib/comercial/http"

type Context = { params: Promise<{ id: string }> }
export async function GET(_request: Request, { params }: Context) {
  const denied = await requireAdmin()
  if (denied) return denied
  const contacto = await prisma.contactoComercial.findUnique({ where: { id: (await params).id }, include: detalle })
  return contacto ? NextResponse.json(contacto) : NextResponse.json({ error: "Contacto no encontrado" }, { status: 404 })
}
export async function PATCH(request: Request, { params }: Context) {
  const denied = await requireAdmin()
  return denied || guardar(request, (await params).id)
}
