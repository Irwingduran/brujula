/**
 * Crea un encargo de conciliación para un lead y escribe el payload que se le
 * manda al validador. Sin envío: sólo deja la fila y lo imprime, para probar
 * el camino de regreso antes de que exista el webhook de Valente.
 *
 *   npx tsx scripts/encargar-validacion.ts <leadId> [--enviar]
 *
 * Con --enviar manda el payload al webhook si VALIDADOR_WEBHOOK_URL y
 * VALIDADOR_WEBHOOK_KEY están configuradas.
 */
import { prisma } from "../lib/prisma"
import { encargarValidacion } from "../lib/validador/encargar"
import { enviarAValidador, validadorConfigurado } from "../lib/validador/enviar"

async function main() {
  const leadId = process.argv[2]
  if (!leadId) {
    console.error("Falta el leadId: npx tsx scripts/encargar-validacion.ts <leadId> [--enviar]")
    process.exit(1)
  }
  const encargo = await encargarValidacion(leadId)
  if (!encargo.ok || !encargo.payload) {
    console.error(`No se pudo encargar: ${encargo.error}`)
    process.exit(1)
  }
  console.log(JSON.stringify(encargo.payload, null, 2))
  console.error(`\nValidacion ${encargo.id} creada en estado «pendiente».`)
  console.error(`Camino de regreso: POST /api/validador/${encargo.id}/resultado`)

  if (process.argv.includes("--enviar")) {
    if (!validadorConfigurado()) {
      console.error("No hay webhook configurado; nada enviado.")
      return
    }
    const envio = await enviarAValidador(encargo.payload)
    await prisma.validacion.update({
      where: { id: encargo.id },
      data: envio.ok
        ? { estado: "enviada", enviado_at: new Date(), intentos: { increment: 1 } }
        : { estado: "fallida", intentos: { increment: 1 }, errores: [envio.error ?? "error desconocido"] },
    })
    console.error(envio.ok ? `Enviado (HTTP ${envio.status}).` : `Falló el envío: ${envio.error}`)
  }
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
