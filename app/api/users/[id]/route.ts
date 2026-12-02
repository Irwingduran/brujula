import { NextResponse } from "next/server"
import { compare, hash } from "bcryptjs"
import { Prisma } from "@prisma/client"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { MINIMO_CONTRASENA } from "@/lib/auth/contrasena"
import { obtenerSesionAdmin, requireAdmin, requireSuperadmin } from "@/lib/auth/require-admin"

// SEG-001 — Ver el comentario de `app/api/users/route.ts`. Aquí además se
// reparte el permiso: un admin solo puede cambiar su propio nombre y su
// contraseña; tocar el rol, el email, la cuenta de alguien más o desactivar a
// alguien es cosa del dueño. Y nunca se puede quedar la casa sin dueño.

const UsuarioCambioSchema = z
  .object({
    name: z.string().trim().min(1, "El nombre no puede ir vacío").max(120).optional(),
    email: z.string().trim().toLowerCase().email("El email no es válido").optional(),
    password: z.string().min(MINIMO_CONTRASENA, `La contraseña necesita al menos ${MINIMO_CONTRASENA} caracteres`).max(200).optional(),
    // Para cambiar TU PROPIA contraseña hay que saber la actual: si no, una
    // sesión robada o un XSS bastarían para quedarse con la cuenta. Un
    // superadmin que cambia la de alguien más no la necesita (es justo el caso
    // de «se me olvidó»).
    password_actual: z.string().min(1).max(200).optional(),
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

/**
 * Quedarse sin ningún superadmin activo deja la instalación sin quién
 * administre. La cuenta va DENTRO de la transacción que escribe: contar fuera
 * y escribir después deja que dos degradaciones simultáneas vean «somos dos» y
 * acaben dejando cero.
 */
async function esElUltimoSuperadmin(
  tx: Prisma.TransactionClient,
  usuario: { role: string; active: boolean },
) {
  if (usuario.role !== "superadmin" || !usuario.active) return false
  return (await tx.user.count({ where: { role: "superadmin", active: true } })) <= 1
}

/** Error con el código HTTP que le toca, para salir de dentro de la transacción. */
class ErrorDeUsuario extends Error {
  constructor(readonly status: number, mensaje: string) {
    super(mensaje)
  }
}

/**
 * Corre la escritura en serializable y reintenta una vez si Postgres aborta
 * por conflicto de serialización (P2034). Si vuelve a pasar, es que de verdad
 * hay dos cambios peleando: 409 y que el admin recargue.
 */
async function enSerie<T>(trabajo: (tx: Prisma.TransactionClient) => Promise<T>) {
  for (const intento of [1, 2]) {
    try {
      return await prisma.$transaction(trabajo, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      })
    } catch (error) {
      const esConflicto =
        error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034"
      if (esConflicto && intento === 1) continue
      if (esConflicto) throw new ErrorDeUsuario(409, "Otro cambio se guardó antes. Recarga la lista de usuarios.")
      throw error
    }
  }
  throw new ErrorDeUsuario(409, "No se pudo guardar el cambio; vuelve a intentarlo.")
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

    // bcrypt va FUERA de la transacción (B-5). Cuesta ~250 ms, y la
    // transacción es serializable con reintento: dentro, un conflicto la haría
    // repetir, alargando la ventana de conflicto y acercándose al tope de 5 s
    // que Prisma pone a las transacciones interactivas.
    const passwordHash = cambios.password ? await hash(cambios.password, 12) : undefined

    // El `compare` de la contraseña actual sí necesita el hash guardado, así
    // que vive dentro; se memoriza para que un reintento por serialización no
    // vuelva a correr bcrypt sobre lo mismo.
    let actualVerificada: { contra: string; coincide: boolean } | null = null

    const user = await enSerie(async (tx) => {
      const existing = await tx.user.findUnique({ where: { id } })
      if (!existing) throw new ErrorDeUsuario(404, "Usuario no encontrado")

      // Se mira qué cambia de verdad, no qué viene en el cuerpo: el formulario
      // del admin (components/admin/user-form-modal.tsx) manda siempre el rol,
      // el email y el estado, así que exigir superadmin por venir presentes le
      // impediría a un admin hasta cambiarse el nombre. Reenviar el valor
      // actual no es un cambio; cambiarlo sigue siendo cosa del dueño.
      if (sesion.role !== "superadmin") {
        const cambiados = CAMPOS_DE_SUPERADMIN.filter((campo) => cambia(campo, cambios, existing))
        if (cambiados.length > 0) {
          throw new ErrorDeUsuario(403, `Requiere permisos de superadmin para cambiar: ${cambiados.join(", ")}`)
        }
      }

      // Cambiarse la contraseña propia exige saber la actual.
      if (cambios.password && sesion.id === id) {
        if (!cambios.password_actual) {
          throw new ErrorDeUsuario(400, "Escribe tu contraseña actual para cambiarla")
        }
        if (actualVerificada?.contra !== existing.password_hash) {
          actualVerificada = {
            contra: existing.password_hash,
            coincide: await compare(cambios.password_actual, existing.password_hash),
          }
        }
        if (!actualVerificada.coincide) {
          throw new ErrorDeUsuario(403, "La contraseña actual no coincide")
        }
      }

      const pierdeElRol = cambios.role !== undefined && cambios.role !== "superadmin"
      const seDesactiva = cambios.active === false
      if ((pierdeElRol || seDesactiva) && (await esElUltimoSuperadmin(tx, existing))) {
        throw new ErrorDeUsuario(409, "No puedes dejar la instalación sin superadmin activo")
      }

      const data: Record<string, unknown> = {}

      if (cambios.name !== undefined) data.name = cambios.name
      if (cambios.email !== undefined) {
        const emailOwner = await tx.user.findUnique({ where: { email: cambios.email } })
        if (emailOwner && emailOwner.id !== id) {
          throw new ErrorDeUsuario(409, "Ese email ya está en uso")
        }
        data.email = cambios.email
      }
      if (cambios.role !== undefined) data.role = cambios.role
      if (cambios.active !== undefined) data.active = cambios.active
      if (passwordHash) {
        data.password_hash = passwordHash
      }

      return tx.user.update({ where: { id }, data, select: SELECT_PUBLICO })
    })

    return NextResponse.json(user)
  } catch (error) {
    if (error instanceof ErrorDeUsuario) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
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

    await enSerie(async (tx) => {
      const existing = await tx.user.findUnique({ where: { id } })
      if (!existing) throw new ErrorDeUsuario(404, "Usuario no encontrado")

      // Borrar al último superadmin rompe la misma regla que quitarle el rol.
      if (await esElUltimoSuperadmin(tx, existing)) {
        throw new ErrorDeUsuario(409, "No puedes dejar la instalación sin superadmin activo")
      }

      await tx.user.delete({ where: { id } })
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    if (error instanceof ErrorDeUsuario) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    console.error("Error al eliminar usuario:", error)
    return NextResponse.json({ error: "Error al eliminar usuario" }, { status: 500 })
  }
}
