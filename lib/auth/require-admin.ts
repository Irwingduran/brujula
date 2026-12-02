import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { redirect } from "next/navigation"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"

/**
 * Guards de sesión del panel. Todos pasan por `obtenerSesionAdminVigente()`,
 * que es la única que decide si una sesión sirve.
 *
 * Por qué consultar la base en cada petición: el JWT dura horas y lleva el rol
 * del momento del login, así que sin esta consulta un usuario desactivado
 * seguiría entrando hasta que su token venza, y un superadmin degradado
 * conservaría el rol. Es una lectura por llave primaria; el panel es de bajo
 * volumen y la alternativa es dejar una puerta abierta durante horas.
 *
 * El middleware sigue siendo la barrera gruesa (solo mira el token). La
 * revocación se hace aquí, en el layout, en las páginas y en las acciones.
 */

export type SesionAdmin = { id: string; email: string; role: string }

/**
 * Tres estados, no dos. La diferencia importa: «no hay cookie» y «hay cookie
 * pero ya no sirve» se atienden distinto. A quien nunca entró se le muestra el
 * login; a quien trae una cookie revocada hay que borrársela primero, porque
 * si no se queda dando vueltas con una sesión que ya no vale (M-1).
 */
export type EstadoSesion =
  | { tipo: "sin_sesion" }
  | { tipo: "revocada" }
  | { tipo: "vigente"; sesion: SesionAdmin }

export async function estadoSesionAdmin(): Promise<EstadoSesion> {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return { tipo: "sin_sesion" }

  const usuario = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { active: true, role: true },
  })
  if (!usuario || !usuario.active) return { tipo: "revocada" }

  return {
    tipo: "vigente",
    // El rol que vale es el de la base, no el que viajaba en el token.
    sesion: { id: session.user.id, email: session.user.email ?? "", role: usuario.role },
  }
}

/**
 * La sesión, con el rol tal como está HOY en la base. Devuelve null si no hay
 * sesión, si el usuario ya no existe o si está desactivado.
 */
export async function obtenerSesionAdminVigente(): Promise<SesionAdmin | null> {
  const estado = await estadoSesionAdmin()
  return estado.tipo === "vigente" ? estado.sesion : null
}

/**
 * Guard para rutas de API que solo debe usar el admin. El middleware únicamente
 * protege páginas bajo `/admin/:path*`, así que las rutas de API que devuelven
 * o modifican datos necesitan su propio chequeo de sesión.
 *
 * Devuelve el 401 a retornar tal cual, o null si la sesión es válida.
 */
export async function requireAdmin() {
  const sesion = await obtenerSesionAdminVigente()
  if (!sesion) {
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
  const sesion = await obtenerSesionAdminVigente()
  if (!sesion) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }
  if (sesion.role !== "superadmin") {
    return NextResponse.json({ error: "Requiere permisos de superadmin" }, { status: 403 })
  }
  return null
}

/**
 * Quién está actuando, para registrar en la bitácora quién aprobó algo.
 * Devuelve null si no hay sesión vigente; no responde por su cuenta.
 */
export async function obtenerSesionAdmin() {
  return obtenerSesionAdminVigente()
}

/**
 * Versión para páginas y acciones de servidor: si no hay sesión vigente,
 * manda al login en vez de responder un 401.
 *
 * Hace falta en cada página que lea datos, no solo en el layout: los layouts
 * no se vuelven a ejecutar en las navegaciones del lado del cliente, así que
 * un layout que redirige no alcanza para proteger lo que cada página consulta.
 */
export async function exigirSesionAdmin(): Promise<SesionAdmin> {
  const estado = await estadoSesionAdmin()
  // Con una cookie revocada no alcanza con mandar al login: hay que borrarla,
  // o la persona vuelve a caer aquí en cada navegación.
  if (estado.tipo === "revocada") redirect("/api/sesion/expirada")
  if (estado.tipo === "sin_sesion") redirect("/admin/login")
  return estado.sesion
}

/** Como `exigirSesionAdmin()`, pero además exige ser el dueño. */
export async function exigirSuperadmin(): Promise<SesionAdmin> {
  const sesion = await exigirSesionAdmin()
  if (sesion.role !== "superadmin") redirect("/admin")
  return sesion
}
