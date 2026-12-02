import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { reintentarVisitasAgente } from "@/lib/visitas/agente"
import { reintentarValidacionesVaradas } from "@/lib/validador/reintentar"
import { cronAutorizado } from "@/lib/auth/cron"

// DATA-011 / DATA-013 / OPS-004 / OPS-005 — Purga diaria de sesiones vencidas.
// Invocada por Vercel Cron (ver vercel.json). Autenticada con CRON_SECRET:
// Vercel Cron llama esta ruta sin sesión de usuario, así que se valida un
// secreto compartido en el header Authorization en vez de depender de
// NextAuth. Borra WizardSession sin lead vencidas y reintenta las visitas
// por fuera cuyo webhook falló o que vencieron sin resultado.
export async function GET(request: Request) {
  // Las respuestas no cambian: 500 si falta el secreto, 401 si no coincide.
  // Lo que cambia es la comparación, que ahora no filtra por tiempo
  // (lib/auth/cron.ts).
  if (!process.env.CRON_SECRET) {
    console.error("CRON_SECRET no configurado; se rechaza la purga por seguridad")
    return NextResponse.json({ error: "Cron no configurado" }, { status: 500 })
  }
  if (!cronAutorizado(request)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }

  try {
    const wizardResult = await prisma.wizardSession.deleteMany({
      where: {
        lead_id: null,
        purge_at: { lt: new Date() },
      },
    })

    console.info(`[wizard-session-purge] ${wizardResult.count} wizard purgadas`)

    const visitas = await reintentarVisitasAgente()
    if (visitas.reenviadas || visitas.fallidas) console.info(`[visita-agente] reenviadas=${visitas.reenviadas} fallidas=${visitas.fallidas}`)

    // Validaciones varadas que nadie está mirando (las miradas se reintentan
    // solas desde el sondeo de la pantalla de espera).
    const validaciones = await reintentarValidacionesVaradas()
    if (validaciones.reenviadas || validaciones.fallidas) {
      console.info(`[validador] reintentos del cron: reenviadas=${validaciones.reenviadas} fallidas=${validaciones.fallidas}`)
    }

    return NextResponse.json({ ok: true, purged: { wizard: wizardResult.count }, visitas, validaciones })
  } catch (error) {
    console.error("Error purgando wizard sessions:", error)
    return NextResponse.json({ error: "Error al purgar sesiones" }, { status: 500 })
  }
}
