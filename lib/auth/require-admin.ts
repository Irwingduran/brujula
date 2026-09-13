import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"

/**
 * Guard para rutas de `/api/leads/**` que solo debe usar el admin. El
 * middleware únicamente protege páginas bajo `/admin/:path*`, así que las
 * rutas de API que devuelven o modifican datos de leads necesitan su propio
 * chequeo de sesión (ver docs/tasks/PLAN-MEJORAS-APP.md #1).
 *
 * Devuelve el 401 a retornar tal cual, o null si la sesión es válida.
 */
export async function requireAdmin() {
  const session = await getServerSession(authOptions)
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }
  return null
}
