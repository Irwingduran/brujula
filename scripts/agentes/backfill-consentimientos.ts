// Lleva los permisos que ya existían (Lead.consentimiento_seguimiento_at) a la
// tabla Consentimiento. Hay que correrlo UNA vez después de aplicar la
// migración 20261201120000_add_seguimiento_clientes.
//
//   pnpm agentes:backfill-consentimientos            # ensayo: cuenta, no escribe
//   pnpm agentes:backfill-consentimientos --aplicar  # escribe
//
// Es idempotente: se puede volver a correr sin duplicar nada. No toca la
// columna original del lead.
import { backfillConsentimientos } from "../../lib/agentes/backfill-consentimientos"
import { prisma } from "../../lib/prisma"

async function main() {
  const aplicar = process.argv.includes("--aplicar")
  const r = await backfillConsentimientos({ aplicar })

  console.log("")
  console.log(aplicar ? "  APLICADO" : "  ENSAYO (no se escribió nada; agrega --aplicar)")
  console.log("  ────────────────────────────────────────────")
  console.log(`  Leads con la casilla marcada   ${r.leadsConCasilla}`)
  console.log(`  Filas de correo ${aplicar ? "creadas" : "por crear"}       ${r.creados.email}`)
  console.log(`  Filas de WhatsApp ${aplicar ? "creadas" : "por crear"}     ${r.creados.whatsapp}`)
  console.log(`  Ya existían, se saltaron       ${r.yaEstaban}`)
  console.log(`  Sin contacto todavía           ${r.sinContacto}`)
  if (r.sinContacto > 0) {
    console.log("")
    console.log("  Las filas sin contacto quedan con lead_id y se adoptan solas")
    console.log("  cuando se cree el ContactoComercial de ese lead.")
  }
  console.log("")
}

main()
  .catch((error) => {
    console.error("\n✗ El relleno falló:", error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
