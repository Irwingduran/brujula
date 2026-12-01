// Crea el ContactoComercial que le falta a los leads que llegaron por el
// wizard sin pasar por el panel, para poder darles seguimiento.
//
//   pnpm agentes:backfill-contactos            # ensayo: lista, no escribe
//   pnpm agentes:backfill-contactos --aplicar  # escribe
//
// NO se corre en la migración, a propósito: crear contactos en masa es una
// decisión del dueño, no un efecto secundario de un deploy. Es idempotente.
import { asegurarContactoDeLead } from "../../lib/comercial/events"
import { prisma } from "../../lib/prisma"

async function main() {
  const aplicar = process.argv.includes("--aplicar")
  const limite = Number(process.argv.find((a) => a.startsWith("--limite="))?.split("=")[1] ?? 0)

  const sinContacto = await prisma.lead.findMany({
    where: { contacto_comercial: null },
    select: { id: true, nombre: true, nombre_negocio: true, created_at: true },
    orderBy: { created_at: "desc" },
    ...(limite > 0 ? { take: limite } : {}),
  })

  console.log("")
  console.log(aplicar ? "  APLICADO" : "  ENSAYO (no se escribió nada; agrega --aplicar)")
  console.log(`  Leads sin contacto: ${sinContacto.length}`)
  console.log("")

  let creados = 0
  for (const lead of sinContacto) {
    const etiqueta = `${lead.nombre_negocio || lead.nombre} · ${lead.created_at.toISOString().slice(0, 10)}`
    if (aplicar) {
      const contacto = await asegurarContactoDeLead(lead.id)
      if (contacto) creados++
      console.log(`  ${contacto ? "✓" : "—"} ${etiqueta}`)
    } else {
      console.log(`  · ${etiqueta}`)
    }
  }

  if (aplicar) console.log(`\n  Contactos creados: ${creados}\n`)
  else console.log("\n  Vuelve a correrlo con --aplicar para crearlos.\n")
}

main()
  .catch((error) => {
    console.error("\n✗ El relleno falló:", error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
