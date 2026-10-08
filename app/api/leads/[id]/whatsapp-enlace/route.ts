import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { createPublicResultAccess } from "@/lib/public-result-access"
import { requireAdmin } from "@/lib/auth/require-admin"
import { enlaceWhatsApp } from "@/lib/whatsapp-enlace"

// Sólo admin: arma el enlace wa.me para escribirle al lead desde el WhatsApp
// del admin (BUG-023). No envía nada ni marca campos del lead.
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await requireAdmin()
  if (denied) return denied

  const { id } = await params
  const lead = await prisma.lead.findUnique({ where: { id }, select: { id: true, nombre: true, telefono: true } })
  if (!lead) {
    return NextResponse.json({ error: "Lead no encontrado" }, { status: 404 })
  }
  if (!lead.telefono) {
    return NextResponse.json({ error: "El lead no tiene teléfono registrado" }, { status: 400 })
  }

  const baseUrl = process.env.NEXTAUTH_URL || "http://localhost:3000"
  const token = await createPublicResultAccess(lead.id)
  const url = enlaceWhatsApp(lead.telefono, lead.nombre, `${baseUrl}/resultado/${encodeURIComponent(token)}`)
  if (!url) {
    return NextResponse.json({ error: "El teléfono registrado no parece válido" }, { status: 400 })
  }
  return NextResponse.json({ url })
}
