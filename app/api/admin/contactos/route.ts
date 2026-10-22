import { NextResponse } from "next/server"
import { requireAdmin } from "@/lib/auth/require-admin"
import { prisma } from "@/lib/prisma"
import { guardar } from "@/lib/comercial/http"

export async function GET() {
  const denied = await requireAdmin()
  if (denied) return denied
  const contactos = await prisma.contactoComercial.findMany({ orderBy: [{ siguiente_fecha: { sort: "asc", nulls: "last" } }, { created_at: "desc" }] })
  return NextResponse.json(contactos)
}

export async function POST(request: Request) {
  const denied = await requireAdmin()
  return denied || guardar(request)
}
