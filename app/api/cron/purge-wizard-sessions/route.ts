import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"

// DATA-011 / OPS-004 / OPS-005 — Purga diaria de WizardSession vencidas.
// Invocada por Vercel Cron (ver vercel.json). Autenticada con CRON_SECRET:
// Vercel Cron llama esta ruta sin sesión de usuario, así que se valida un
// secreto compartido en el header Authorization en vez de depender de
// NextAuth. Sólo borra sesiones sin lead_id — una sesión promovida a Lead
// nunca se purga por esta vía, forma parte del historial del Lead.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret) {
    console.error("CRON_SECRET no configurado; se rechaza la purga por seguridad")
    return NextResponse.json({ error: "Cron no configurado" }, { status: 500 })
  }

  const authHeader = request.headers.get("authorization")
  if (authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }

  try {
    const result = await prisma.wizardSession.deleteMany({
      where: {
        lead_id: null,
        purge_at: { lt: new Date() },
      },
    })

    console.info(`[wizard-session-purge] ${result.count} sesiones purgadas`)
    return NextResponse.json({ ok: true, purged: result.count })
  } catch (error) {
    console.error("Error purgando wizard sessions:", error)
    return NextResponse.json({ error: "Error al purgar sesiones" }, { status: 500 })
  }
}
