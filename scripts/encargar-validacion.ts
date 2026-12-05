/**
 * Crea un encargo de conciliación para un lead y escribe el payload que se le
 * manda al validador. Sin envío: sólo deja la fila y lo imprime, para probar
 * el camino de regreso antes de que exista el webhook de Estocolmo.
 *
 *   npx tsx scripts/encargar-validacion.ts <leadId> [--enviar]
 *
 * Con --enviar manda el payload al webhook si VALIDADOR_WEBHOOK_URL y
 * VALIDADOR_WEBHOOK_KEY están configuradas. A diferencia del encargo
 * automático (encargarSiProcede), este script NO respeta el interruptor ni la
 * guarda de duplicados: es la válvula para forzar un reintento a mano.
 */
import { prisma } from "../lib/prisma"
import { encargarValidacion, encargarYEnviar } from "../lib/validador/encargar"

async function main() {
  const leadId = process.argv[2]
  if (!leadId) {
    console.error("Falta el leadId: npx tsx scripts/encargar-validacion.ts <leadId> [--enviar]")
    process.exit(1)
  }
  const enviar = process.argv.includes("--enviar")
  const encargo = enviar ? await encargarYEnviar(leadId) : await encargarValidacion(leadId)
  if (!encargo.ok || !encargo.payload) {
    console.error(`No se pudo encargar: ${encargo.error}`)
    process.exit(1)
  }
  console.log(JSON.stringify(encargo.payload, null, 2))
  console.error(`\nValidacion ${encargo.id} creada.`)
  console.error(`Camino de regreso: POST /api/validador/${encargo.id}/resultado`)
  if (enviar) {
    console.error("enviado" in encargo && encargo.enviado ? "Enviado." : `No enviado: ${"motivo" in encargo ? encargo.motivo : "?"}`)
  }
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
