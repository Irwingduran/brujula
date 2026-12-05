// Convierte los hechos de negocio pendientes en tareas de seguimiento.
//
//   pnpm agentes:procesar-eventos          # ensayo: dice qué haría
//   pnpm agentes:procesar-eventos --aplicar
//
// Lo mismo que corre el cron diario (app/api/cron/purge-agentes), a mano. Sirve
// justo después de `agentes:backfill-contactos`: los diagnósticos que quedaron
// esperando un ContactoComercial se convierten en tarea sin esperar a mañana.
import { prisma } from "../../lib/prisma"
import { procesarEventosDeDominio } from "../../lib/agentes/procesar-eventos"

async function main() {
  const aplicar = process.argv.includes("--aplicar")

  const pendientes = await prisma.eventoDominio.findMany({
    where: { procesado_at: null },
    orderBy: { created_at: "asc" },
    select: { tipo: true, clave: true, created_at: true, intentos: true, error: true },
  })

  console.log("")
  console.log(aplicar ? "  APLICADO" : "  ENSAYO (no se escribió nada; agrega --aplicar)")
  console.log(`  Eventos pendientes: ${pendientes.length}`)
  console.log("")

  for (const e of pendientes) {
    const cuando = e.created_at.toISOString().slice(0, 16).replace("T", " ")
    const nota = e.error ? ` — ${e.error}` : ""
    console.log(`  · ${cuando}  ${e.tipo}  intentos=${e.intentos}${nota}`)
  }

  if (!aplicar) {
    console.log("")
    return
  }

  const r = await procesarEventosDeDominio()
  console.log("")
  console.log(`  Revisados:      ${r.revisados}`)
  console.log(`  Tareas creadas: ${r.tareas_creadas}`)
  console.log(`  Ya existían:    ${r.ya_existian}`)
  console.log(`  Señales:        ${r.senales}`)
  console.log(`  Siguen pendientes: ${r.pendientes}`)
  console.log(`  Descartados:    ${r.descartados}`)
  console.log("")
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
