import { NextResponse } from "next/server"
import { hash } from "bcryptjs"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { obtenerSesionAdmin, requireAdmin, requireSuperadmin } from "@/lib/auth/require-admin"

// SEG-001 — Ver el comentario de `app/api/users/route.ts`. Aquí además se
// reparte el permiso: un admin solo puede cambiar su propio nombre y su
// contraseña; tocar el rol, el email, la cuenta de alguien más o desactivar a
// alguien es cosa del dueño. Y nunca se puede quedar la casa sin dueño.

const UsuarioCambioSchema = z
  .object({
    name: z.string().trim().min(1, "El nombre no puede ir vacío").max(120).optional(),
    email: z.string().trim().toLowerCase().email("El email no es válido").optional(),
    password: z.string().min(12, "La contraseña necesita al menos 12 caracteres").max(200).optional(),
    role: z.enum(["admin", "superadmin"]).optional(),
    active: z.boolean().optional(),
  })
  .strict()

const SELECT_PUBLICO = {
  id: true,
  name: true,
  email: true,
  role: true,
  active: true,
  created_at: true,
  last_login_at: true,
} as const

const CAMPOS_DE_SUPERADMIN = ["role", "active", "email"] as const

/**
 * Si el campo viene en el cuerpo y trae un valor distinto al guardado. El email
 * se compara normalizado: Zod lo pasa a minúsculas, y en la base puede haber
 * direcciones de antes con mayúsculas que no son un cambio real.
 */
function cambia(
  campo: (typeof CAMPOS_DE_SUPERADMIN)[number],
  cambios: z.infer<typeof UsuarioCambioSchema>,
  guardado: { role: string; active: boolean; email: string },
) {
  const nuevo = cambios[campo]
  if (nuevo === undefined) return false
  if (campo === "email") return String(nuevo).trim().toLowerCase() !== guardado.email.trim().toLowerCase()
  return nuevo !== guardado[campo]
}

/** Quedarse sin ningún superadmin activo deja la instalación sin quién administre. */
async function esElUltimoSuperadmin(usuario: { role: string; active: boolean }) {
  if (usuario.role !== "superadmin" || !usuario.active) return false
  return (await prisma.user.count({ where: { role: "superadmin", active: true } })) <= 1
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const noAutorizado = await requireAdmin()
  if (noAutorizado) return noAutorizado
  try {
    const { id } = await params
    const user = await prisma.user.findUnique({
      where: { id },
      select: SELECT_PUBLICO,
    })
    if (!user) {
      return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 })
    }
    return NextResponse.json(user)
  } catch (error) {
    console.error("Error al obtener usuario:", error)
    return NextResponse.json({ error: "Error al obtener usuario" }, { status: 500 })
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const noAutorizado = await requireAdmin()
  if (noAutorizado) return noAutorizado
  try {
    const { id } = await params
    const sesion = await obtenerSesionAdmin()
    if (!sesion) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    }

    const parsed = UsuarioCambioSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join(". ") },
        { status: 400 },
      )
    }
    const cambios = parsed.data

    if (sesion.role !== "superadmin" && sesion.id !== id) {
      return NextResponse.json(
        { error: "Solo puedes editar tu propia cuenta" },
        { status: 403 },
      )
    }

    const existing = await prisma.user.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 })
    }

    // Se mira qué cambia de verdad, no qué viene en el cuerpo: el formulario del
    // admin (components/admin/user-form-modal.tsx) manda siempre el rol, el
    // email y el estado, así que exigir superadmin por venir presentes le
    // impediría a un admin hasta cambiarse el nombre. Reenviar el valor actual
    // no es un cambio; cambiarlo sigue siendo cosa del dueño.
    if (sesion.role !== "superadmin") {
      const cambiados = CAMPOS_DE_SUPERADMIN.filter((campo) => cambia(campo, cambios, existing))
      if (cambiados.length > 0) {
        return NextResponse.json(
          { error: `Requiere permisos de superadmin para cambiar: ${cambiados.join(", ")}` },
          { status: 403 },
        )
      }
    }

    const pierdeElRol = cambios.role !== undefined && cambios.role !== "superadmin"
    const seDesactiva = cambios.active === false
    if ((pierdeElRol || seDesactiva) && (await esElUltimoSuperadmin(existing))) {
      return NextResponse.json(
        { error: "No puedes dejar la instalación sin superadmin activo" },
        { status: 409 },
      )
    }

    const data: Record<string, unknown> = {}

    if (cambios.name !== undefined) data.name = cambios.name
    if (cambios.email !== undefined) {
      const emailOwner = await prisma.user.findUnique({ where: { email: cambios.email } })
      if (emailOwner && emailOwner.id !== id) {
        return NextResponse.json({ error: "Ese email ya está en uso" }, { status: 409 })
      }
      data.email = cambios.email
    }
    if (cambios.role !== undefined) data.role = cambios.role
    if (cambios.active !== undefined) data.active = cambios.active
    if (cambios.password) {
      data.password_hash = await hash(cambios.password, 12)
    }

    const user = await prisma.user.update({
      where: { id },
      data,
      select: SELECT_PUBLICO,
    })

    return NextResponse.json(user)
  } catch (error) {
    console.error("Error al actualizar usuario:", error)
    return NextResponse.json({ error: "Error al actualizar usuario" }, { status: 500 })
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const noAutorizado = await requireSuperadmin()
  if (noAutorizado) return noAutorizado
  try {
    const { id } = await params

    const existing = await prisma.user.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 })
    }

    // Borrar al último superadmin rompe la misma regla que quitarle el rol.
    if (await esElUltimoSuperadmin(existing)) {
      return NextResponse.json(
        { error: "No puedes dejar la instalación sin superadmin activo" },
        { status: 409 },
      )
    }

    await prisma.user.delete({ where: { id } })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error al eliminar usuario:", error)
    return NextResponse.json({ error: "Error al eliminar usuario" }, { status: 500 })
  }
}
