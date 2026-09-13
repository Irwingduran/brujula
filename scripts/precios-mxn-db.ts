/**
 * Migra SOLO los precios de la tabla Service a los valores en MXN de
 * lib/servicios/catalog.ts, emparejando por slug. No toca nombre,
 * descripciones, industrias ni las asignaciones a leads (LeadService).
 *
 *   npx tsx scripts/precios-mxn-db.ts --dry-run   # muestra antes → después, no escribe
 *   npx tsx scripts/precios-mxn-db.ts             # aplica
 *
 * Es idempotente: si un servicio ya tiene el precio en MXN, lo salta.
 */
import { PrismaClient } from "@prisma/client"
import { SERVICES_CATALOG } from "../lib/servicios/catalog"

const prisma = new PrismaClient()
const dryRun = process.argv.includes("--dry-run")

async function main() {
  const rows = await prisma.service.findMany({ select: { slug: true, price_monthly: true, price_setup: true } })
  const bySlug = new Map(rows.map((r) => [r.slug, r]))

  let cambiados = 0
  let sinCambio = 0
  const faltantes: string[] = []

  for (const svc of SERVICES_CATALOG) {
    const row = bySlug.get(svc.slug)
    if (!row) {
      faltantes.push(svc.slug)
      continue
    }
    const mismoMensual = (row.price_monthly ?? null) === (svc.price_monthly ?? null)
    const mismoSetup = (row.price_setup ?? null) === (svc.price_setup ?? null)
    if (mismoMensual && mismoSetup) {
      sinCambio++
      continue
    }

    console.log(`${svc.slug}`)
    if (!mismoMensual) console.log(`   mensual: ${row.price_monthly ?? "—"}  →  ${svc.price_monthly ?? "—"}`)
    if (!mismoSetup) console.log(`   setup:   ${row.price_setup ?? "—"}  →  ${svc.price_setup ?? "—"}`)

    if (!dryRun) {
      await prisma.service.update({
        where: { slug: svc.slug },
        data: { price_monthly: svc.price_monthly ?? null, price_setup: svc.price_setup ?? null },
      })
    }
    cambiados++
  }

  const enBdNoEnCatalogo = rows.filter((r) => !SERVICES_CATALOG.some((s) => s.slug === r.slug))

  console.log("")
  console.log(`${dryRun ? "[DRY-RUN] Se actualizarían" : "Actualizados"}: ${cambiados}`)
  console.log(`Ya en MXN (sin cambio): ${sinCambio}`)
  if (faltantes.length) console.log(`En catalog.ts pero no en BD (no se crean aquí): ${faltantes.join(", ")}`)
  if (enBdNoEnCatalogo.length) {
    console.log(`Solo en BD, revisar a mano en /admin/servicios: ${enBdNoEnCatalogo.map((r) => `${r.slug} (${r.price_monthly ?? "—"})`).join(", ")}`)
  }
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
