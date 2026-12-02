import { NextResponse } from "next/server"
import { hash } from "bcryptjs"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { requireAdmin, requireSuperadmin } from "@/lib/auth/require-admin"
import { MINIMO_CONTRASENA } from "@/lib/auth/contrasena"

// SEG-001 — Estas rutas estuvieron abiertas: cualquiera podía listar el equipo
// y, peor, crearse un usuario con `role: "superadmin"` desde el cuerpo. El
// middleware solo cubre páginas bajo `/admin/:path*`, así que el guard va aquí.
// Leer el equipo lo puede hacer cualquier admin; crear gente, solo el dueño.

const UsuarioNuevoSchema = z
  .object({
    name: z.string().trim().min(1, "El nombre no puede ir vacío").max(120),
    email: z.string().trim().toLowerCase().email("El email no es válido"),
    password: z.string().min(MINIMO_CONTRASENA, `La contraseña necesita al menos ${MINIMO_CONTRASENA} caracteres`).max(200),
    role: z.enum(["admin", "superadmin"]).default("admin"),
    active: z.boolean().default(true),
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

export async function GET(request: Request) {
  const noAutorizado = await requireAdmin()
  if (noAutorizado) return noAutorizado
  try {
    const { searchParams } = new URL(request.url)
    const includeInactive = searchParams.get("include_inactive") === "true"

    const users = await prisma.user.findMany({
      where: includeInactive ? {} : { active: true },
      orderBy: { created_at: "desc" },
      select: SELECT_PUBLICO,
    })

    return NextResponse.json(users)
  } catch (error) {
    console.error("Error al obtener usuarios:", error)
    return NextResponse.json({ error: "Error al obtener usuarios" }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const noAutorizado = await requireSuperadmin()
  if (noAutorizado) return noAutorizado
  try {
    const parsed = UsuarioNuevoSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join(". ") },
        { status: 400 },
      )
    }
    const datos = parsed.data

    const existing = await prisma.user.findUnique({ where: { email: datos.email } })
    if (existing) {
      return NextResponse.json({ error: "Ya existe un usuario con ese email" }, { status: 409 })
    }

    const password_hash = await hash(datos.password, 12)

    const user = await prisma.user.create({
      data: {
        name: datos.name,
        email: datos.email,
        password_hash,
        role: datos.role,
        active: datos.active,
      },
      select: SELECT_PUBLICO,
    })

    return NextResponse.json(user, { status: 201 })
  } catch (error) {
    console.error("Error al crear usuario:", error)
    return NextResponse.json({ error: "Error al crear usuario" }, { status: 500 })
  }
}
