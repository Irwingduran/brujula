import { NextResponse, after } from "next/server"
import { randomUUID } from "crypto"
import { prisma } from "@/lib/prisma"
import { limitWizardSessionCreate, limitWizardSessionPatch } from "@/lib/rate-limit"
import { getWizardSessionId, setWizardSessionCookie } from "@/lib/wizard/session-cookie"
import { getClientIp } from "@/lib/http/client-ip"
import { versionPrivacidadConocida } from "@/lib/privacidad"
import { encargarVisitaDesdeSesion } from "@/lib/visitas/agente"

// DATA-011 — progreso incremental del wizard antes de completarse.
// El identificador de sesión vive en una cookie httpOnly generada aquí;
// nunca se acepta un id que el cliente proponga por parámetro o body.
// Retención: 30 días desde la creación (purge_at), sin renovarse por
// actividad, para no extender indefinidamente el plazo (ver CHANGELOG
// Fase 2). Ninguna sesión sin lead_id puede disparar correo, WhatsApp
// ni entrar al pipeline — esta ruta no lo hace. La única salida hacia
// afuera es el encargo de la visita por fuera al agente (al salir del
// paso 1): investiga al negocio, no contacta al prospecto.

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000

// POST /api/wizard-session — Crea una sesión nueva y devuelve la cookie.
// Se llama al capturar el nombre, al inicio del wizard. El cuerpo sólo trae
// la versión de los textos de privacidad que muestra la página (FORM-010).
export async function POST(request: Request) {
  try {
    const ip = getClientIp(request)
    const { success } = await limitWizardSessionCreate(ip)
    if (!success) {
      return NextResponse.json(
        { error: "Demasiados intentos. Espera un momento." },
        { status: 429 }
      )
    }

    const id = randomUUID()
    const now = new Date()
    const purgeAt = new Date(now.getTime() + THIRTY_DAYS_MS)

    // FORM-010: el enlace al aviso está junto al campo del nombre, así que
    // created_at es la fecha en que se mostró. Una página anterior no manda
    // cuerpo y la sesión queda sin constancia.
    const body = await request.json().catch(() => null)

    await prisma.wizardSession.create({
      data: {
        id,
        purge_at: purgeAt,
        aviso_version: versionPrivacidadConocida(body?.privacidad_version),
      },
    })

    await setWizardSessionCookie(id)

    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (error) {
    console.error("Error creando wizard session:", error)
    return NextResponse.json({ error: "Error al crear la sesión" }, { status: 500 })
  }
}

// PATCH /api/wizard-session — Actualiza el progreso de la sesión actual.
// Identifica la sesión por la cookie, nunca por un id en el body.
// El payload es el estado acumulado completo (no un diff): el servidor
// siempre sobrescribe con lo último que recibe, sin lógica de merge.
export async function PATCH(request: Request) {
  try {
    const sessionId = await getWizardSessionId()
    if (!sessionId) {
      return NextResponse.json({ error: "No existe una sesión activa" }, { status: 400 })
    }

    const { success } = await limitWizardSessionPatch(sessionId)
    if (!success) {
      return NextResponse.json(
        { error: "Demasiados intentos. Espera un momento." },
        { status: 429 }
      )
    }

    const body = await request.json()
    const pasoActual = typeof body?.paso_actual === "number" ? body.paso_actual : undefined
    const payload = body?.payload
    const nombre = typeof body?.nombre === "string" ? body.nombre : undefined
    const email = typeof body?.email === "string" ? body.email : undefined
    const qa = body?.qa === true

    if (pasoActual === undefined || payload === undefined) {
      return NextResponse.json(
        { error: "Faltan campos requeridos: paso_actual, payload" },
        { status: 400 }
      )
    }

    const existing = await prisma.wizardSession.findUnique({
      where: { id: sessionId },
      select: { lead_id: true },
    })

    if (!existing) {
      // Cookie huérfana (sesión purgada o inexistente): no se recrea con
      // el id del cliente, porque eso permitiría elegir el identificador.
      return NextResponse.json({ error: "La sesión ya no existe" }, { status: 410 })
    }

    if (existing.lead_id) {
      // Sesión ya promovida a Lead: se congela, no se le siguen aplicando escrituras.
      return NextResponse.json({ ok: true, promoted: true })
    }

    await prisma.wizardSession.update({
      where: { id: sessionId },
      data: {
        paso_actual: pasoActual,
        payload,
        ...(nombre !== undefined ? { nombre } : {}),
        ...(email !== undefined ? { email } : {}),
      },
    })

    // Al salir del paso 1 (paso_actual pasa a 1) ya hay negocio y ciudad:
    // se encarga la visita por fuera al agente mientras el usuario sigue
    // contestando. Corre después de responder; nunca bloquea ni falla el PATCH.
    if (pasoActual >= 1) {
      after(() => encargarVisitaDesdeSesion(sessionId, payload, qa))
    }

    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("Error actualizando wizard session:", error)
    return NextResponse.json({ error: "Error al actualizar la sesión" }, { status: 500 })
  }
}
