// Revoca una credencial de agente, por id o por prefijo.
//
//   pnpm agentes:revocar-token brj_lisb          # por prefijo
//   pnpm agentes:revocar-token clx123...         # por id
//   pnpm agentes:revocar-token --listar          # ver qué hay emitido
//
// Revocar no borra: deja `revocada_at` y apaga la credencial, para que la
// bitácora siga pudiendo decir quién hizo qué con ella.
import { PrismaClient } from "@prisma/client"

const prisma = new PrismaClient()

function fecha(d: Date | null) {
  return d ? d.toISOString().slice(0, 16).replace("T", " ") : "—"
}

async function listar() {
  const credenciales = await prisma.agenteCredencial.findMany({
    orderBy: [{ agente: "asc" }, { created_at: "desc" }],
  })
  if (credenciales.length === 0) {
    console.log("\nNo hay credenciales emitidas. Emite una con: pnpm agentes:emitir-token\n")
    return
  }
  console.log("")
  console.log("agente      prefijo   estado     último uso        nombre")
  for (const c of credenciales) {
    const estado = c.revocada_at ? "revocada" : !c.activo ? "apagada" : c.expira_at && c.expira_at.getTime() <= Date.now() ? "vencida" : "activa"
    console.log(
      `${c.agente.padEnd(11)} ${c.prefijo.padEnd(9)} ${estado.padEnd(10)} ${fecha(c.last_used_at).padEnd(17)} ${c.nombre}`,
    )
  }
  console.log("")
}

async function main() {
  const [arg] = process.argv.slice(2)
  if (!arg || arg === "--listar") {
    await listar()
    if (!arg) {
      console.error("Uso: pnpm agentes:revocar-token <id|prefijo>   (o --listar)\n")
      process.exit(1)
    }
    return
  }

  const candidatas = await prisma.agenteCredencial.findMany({
    where: { OR: [{ id: arg }, { prefijo: arg }] },
  })
  if (candidatas.length === 0) {
    console.error(`\n✗ No encontré ninguna credencial con id o prefijo «${arg}».\n`)
    await listar()
    process.exit(1)
  }
  if (candidatas.length > 1) {
    console.error(`\n✗ «${arg}» coincide con ${candidatas.length} credenciales. Usa el id exacto.\n`)
    await listar()
    process.exit(1)
  }

  const [credencial] = candidatas
  if (credencial.revocada_at) {
    console.log(`\nLa credencial ${credencial.prefijo} (${credencial.nombre}) ya estaba revocada el ${fecha(credencial.revocada_at)}.\n`)
    return
  }

  await prisma.agenteCredencial.update({
    where: { id: credencial.id },
    data: { activo: false, revocada_at: new Date() },
  })
  console.log(`\n✓ Revocada: ${credencial.agente} · ${credencial.nombre} (prefijo ${credencial.prefijo}).`)
  console.log("  Su historial en la bitácora se conserva.\n")
}

main()
  .catch((error) => {
    console.error("\n✗ No se pudo revocar:", error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
