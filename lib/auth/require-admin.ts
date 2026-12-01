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

/**
 * Guard para lo que solo puede tocar el dueño: crear usuarios, cambiar roles,
 * desactivar o borrar a alguien más. Mismo contrato que `requireAdmin()`:
 * devuelve la respuesta a retornar tal cual, o null si la sesión alcanza.
 */
export async function requireSuperadmin() {
  const session = await getServerSession(authOptions)
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }
  if (session.user?.role !== "superadmin") {
    return NextResponse.json({ error: "Requiere permisos de superadmin" }, { status: 403 })
  }
  return null
}

/**
 * Quién está actuando, para registrar en la bitácora quién aprobó algo.
 * Devuelve null si no hay sesión; no responde por su cuenta.
 */
export async function obtenerSesionAdmin() {
  const session = await getServerSession(authOptions)
  if (!session?.user) return null
  const { id, email, role } = session.user
  return { id, email: email ?? "", role }
}
