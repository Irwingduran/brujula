import { PrismaClient } from "@prisma/client"
import { hash } from "bcryptjs"
import { MINIMO_CONTRASENA, contrasenaValida } from "../lib/auth/contrasena"
import { USO, leerArgumentosCreateAdmin } from "../lib/auth/create-admin-args"

const prisma = new PrismaClient()

async function main() {
  // Se prefiere la variable de entorno: lo que va en argv queda en el
  // historial del shell y se ve en la lista de procesos de la máquina.
  const { email, password, name, passwordPorArgv } = leerArgumentosCreateAdmin(process.argv, process.env)

  if (passwordPorArgv) {
    console.warn("⚠ La contraseña va en la línea de comandos: queda en el historial del shell.")
    console.warn("  Mejor: BRUJULA_ADMIN_PASSWORD='…' npx tsx prisma/create-admin.ts <email> [nombre]")
  }

  if (!email || !password) {
    console.error(USO)
    process.exit(1)
  }

  if (!contrasenaValida(password)) {
    console.error(`La contraseña debe tener al menos ${MINIMO_CONTRASENA} caracteres (igual que /api/users).`)
    process.exit(1)
  }

  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) {
    console.error(`Ya existe un usuario con el email: ${email}`)
    process.exit(1)
  }

  const password_hash = await hash(password, 12)

  await prisma.user.create({
    data: {
      name,
      email,
      password_hash,
      role: "superadmin",
      active: true,
    },
  })

  console.log(`\n  ✓ Admin creado: ${email}`)
  console.log(`    Rol: superadmin`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
