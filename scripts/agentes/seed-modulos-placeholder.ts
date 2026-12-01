// Crea dos módulos de relleno para poder probar el plan de un cliente de
// punta a punta ANTES de que el dueño defina el catálogo real (decisión #3).
//
//   pnpm agentes:seed-modulos
//
// Nacen apagados (`activo: false`), sin nombre real y con `precio_centavos`
// en NULL. Eso es a propósito: mientras el precio sea NULL, la ficha de Lisboa
// devuelve `"precio": null` y levanta una señal de dato faltante, así que no
// hay forma de que un precio inventado llegue a un cliente.
//
// Es idempotente (upsert por `clave`) y nunca corre solo.
import { prisma } from "../../lib/prisma"

const MODULOS = [
  { clave: "modulo-1", nombre: "[POR DEFINIR] Módulo 1", orden_sugerido: 1 },
  { clave: "modulo-2", nombre: "[POR DEFINIR] Módulo 2", orden_sugerido: 2 },
]

async function main() {
  for (const modulo of MODULOS) {
    const guardado = await prisma.modulo.upsert({
      where: { clave: modulo.clave },
      // Si el dueño ya le puso nombre o precio, no se le pisa nada.
      update: {},
      create: { ...modulo, precio_centavos: null, activo: false },
    })
    console.log(`  ${guardado.clave}  ${guardado.nombre}  precio: ${guardado.precio_centavos ?? "por definir"}  ${guardado.activo ? "activo" : "apagado"}`)
  }
  console.log("\n  Edítalos cuando el dueño defina nombres, contenido y precios.\n")
}

main()
  .catch((error) => {
    console.error("\n✗ El seed falló:", error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
