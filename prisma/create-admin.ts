import { PrismaClient } from "@prisma/client"
import { hash } from "bcryptjs"
import { MINIMO_CONTRASENA, contrasenaValida } from "../lib/auth/contrasena"

const prisma = new PrismaClient()

async function main() {
  const email = process.argv[2]
  const name = process.argv[4] || "Admin"

  // Se prefiere la variable de entorno: lo que va en argv queda en el
  // historial del shell y se ve en la lista de procesos de la máquina.
  const porVariable = process.env.BRUJULA_ADMIN_PASSWORD
  const password = porVariable || process.argv[3]
  if (!porVariable && process.argv[3]) {
    console.warn("⚠ La contraseña va en la línea de comandos: queda en el historial del shell.")
    console.warn("  Mejor: BRUJULA_ADMIN_PASSWORD='…' npx tsx prisma/create-admin.ts <email>")
  }

  if (!email || !password) {
    console.error("Uso: BRUJULA_ADMIN_PASSWORD='<contraseña-de-12+-caracteres>' npx tsx prisma/create-admin.ts <email> [nombre]")
    console.error("     (o, menos seguro) npx tsx prisma/create-admin.ts <email> <contraseña-de-12+-caracteres> [nombre]")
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
