// Emite una credencial de agente. El token se imprime UNA sola vez: en la base
// solo queda su hash, así que si se pierde hay que emitir otro y revocar este.
//
//   pnpm agentes:emitir-token lisboa "Lisboa · prod" pendientes:read,fichas:read,borradores:write,tareas:write,senales:write
//   pnpm agentes:emitir-token kioto "Kioto · prod" visitas:read,visitas:write --expira 2027-06-30
//
// Entregarlo por un canal seguro y guardarlo como secreto en la plataforma del
// agente; nunca en un prompt, en su memoria de conversación ni en el repo.
import { PrismaClient } from "@prisma/client"
import { generarToken, hashToken, prefijoDeToken } from "../../lib/agentes/core/tokens"
import { esAgente, revisarPermisos, PERMISOS_POR_AGENTE } from "../../lib/agentes/core/permisos"

const prisma = new PrismaClient()

function salir(mensaje: string): never {
  console.error(`\n✗ ${mensaje}\n`)
  console.error('Uso: pnpm agentes:emitir-token <agente> "<nombre>" <scopes separados por coma> [--expira AAAA-MM-DD]')
  console.error(`Agentes y scopes disponibles:`)
  for (const [agente, permisos] of Object.entries(PERMISOS_POR_AGENTE)) {
    console.error(`  ${agente.padEnd(10)} ${permisos.join(",")}`)
  }
  console.error("")
  process.exit(1)
}

async function main() {
  const args = process.argv.slice(2)
  const iExpira = args.indexOf("--expira")
  let expira_at: Date | null = null
  if (iExpira !== -1) {
    const valor = args[iExpira + 1]
    const fecha = valor ? new Date(`${valor}T23:59:59Z`) : new Date("invalid")
    if (Number.isNaN(fecha.getTime())) salir(`--expira no es una fecha válida: ${valor ?? "(vacío)"}`)
    if (fecha.getTime() <= Date.now()) salir("--expira ya pasó")
    expira_at = fecha
    args.splice(iExpira, 2)
  }

  const [agente, nombre, scopes] = args
  if (!agente || !nombre || !scopes) salir("Faltan argumentos")
  if (!esAgente(agente)) salir(`Agente desconocido: ${agente}`)

  const pedidos = scopes.split(",").map((s) => s.trim()).filter(Boolean)
  const { validos, rechazados } = revisarPermisos(agente, pedidos)
  if (rechazados.length > 0) salir(`Scopes que no le corresponden a ${agente}: ${rechazados.join(", ")}`)
  if (validos.length === 0) salir("No quedó ningún scope válido")

  const token = generarToken(agente)
  const credencial = await prisma.agenteCredencial.create({
    data: {
      agente,
      nombre,
      token_hash: hashToken(token),
      prefijo: prefijoDeToken(token),
      permisos: validos,
      expira_at,
    },
  })

  console.log("")
  console.log("════════════════════════════════════════════════════════════════")
  console.log(`  Credencial emitida para ${agente}: ${nombre}`)
  console.log("════════════════════════════════════════════════════════════════")
  console.log("")
  console.log(`  ${token}`)
  console.log("")
  console.log("  ↑ Cópialo AHORA. No se vuelve a mostrar: en la base solo queda el hash.")
  console.log("")
  console.log(`  id        ${credencial.id}`)
  console.log(`  prefijo   ${credencial.prefijo}`)
  console.log(`  scopes    ${validos.join(", ")}`)
  console.log(`  vence     ${expira_at ? expira_at.toISOString() : "nunca"}`)
  console.log("")
  console.log("  Se manda como:  Authorization: Bearer <token>")
  console.log("")
}

main()
  .catch((error) => {
    console.error("\n✗ No se pudo emitir la credencial:", error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
