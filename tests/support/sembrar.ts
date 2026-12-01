// QA-008 — Datos inventados para la base de pruebas (el catálogo de servicios
// lo carga prisma/seed.ts). Nada de aquí sale de producción.
import { PrismaClient } from "@prisma/client"
import { hash } from "bcryptjs"
import { ADMIN_BASICO, ADMIN_PRUEBA, verificarQueNoEsProduccion } from "./entorno.mjs"

verificarQueNoEsProduccion(process.env.DATABASE_URL)
const prisma = new PrismaClient()

async function main() {
  await prisma.user.create({
    data: {
      name: "Admin de pruebas",
      email: ADMIN_PRUEBA.email,
      password_hash: await hash(ADMIN_PRUEBA.password, 4),
      role: "superadmin",
      active: true,
    },
  })
  await prisma.user.create({
    data: {
      name: "Admin sin poderes",
      email: ADMIN_BASICO.email,
      password_hash: await hash(ADMIN_BASICO.password, 4),
      role: "admin",
      active: true,
    },
  })
}

main().finally(() => prisma.$disconnect())
