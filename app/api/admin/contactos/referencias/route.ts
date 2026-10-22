import { NextResponse } from "next/server"
import { requireAdmin } from "@/lib/auth/require-admin"
import { prisma } from "@/lib/prisma"

export async function GET(request: Request) {
  const denied = await requireAdmin()
  if (denied) return denied
  const q = new URL(request.url).searchParams.get("q")?.trim().slice(0, 200) ?? ""
  if (q.length < 2) return NextResponse.json({ leads: [], borradores: [] })
  const filtro = { OR: [{ nombre: { contains: q, mode: "insensitive" as const } }, { email: { contains: q, mode: "insensitive" as const } }] }
  const [leads, borradores] = await Promise.all([
    prisma.lead.findMany({ where: { ...filtro, contacto_comercial: null }, select: { id: true, nombre: true, email: true, created_at: true }, take: 20, orderBy: { created_at: "desc" } }),
    prisma.wizardSession.findMany({ where: { ...filtro, contacto_comercial: null, lead_id: null, purge_at: { gt: new Date() } }, select: { id: true, nombre: true, email: true, paso_actual: true, updated_at: true }, take: 20, orderBy: { updated_at: "desc" } }),
  ])
  return NextResponse.json({ leads, borradores })
}
