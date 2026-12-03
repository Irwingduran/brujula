// ¿Ya se puede vaciar AGENTE_VISITAS_TOKEN / VALIDADOR_TOKEN?
//
//   pnpm agentes:estado-transicion
//
// Solo lee. Nunca imprime tokens, hashes ni valores de variables: de las
// variables solo dice si están definidas.
import { PrismaClient } from "@prisma/client"
import { estadoDeTransicion, VARIABLE_DE_TRANSICION } from "../../lib/agentes/estado-transicion"

const prisma = new PrismaClient()

const fecha = (d: Date | null) => (d ? d.toISOString().slice(0, 16).replace("T", " ") : "—")

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("\n✗ Falta DATABASE_URL: este script lee la base y no puede adivinarla.\n")
    process.exit(1)
  }

  const estados = await estadoDeTransicion(prisma)

  console.log("")
  for (const e of estados) {
    const nombreVariable = VARIABLE_DE_TRANSICION[e.agente as keyof typeof VARIABLE_DE_TRANSICION]
    console.log(`── ${e.agente} ──────────────────────────────────────────`)

    if (e.credenciales.length === 0) {
      console.log("  credenciales   (ninguna activa)")
    } else {
      for (const c of e.credenciales) {
        console.log(
          `  credencial     ${c.prefijo}  último uso: ${fecha(c.last_used_at)}  ` +
            `vence: ${fecha(c.expira_at)}`,
        )
        console.log(`                 scopes: ${c.permisos.join(", ") || "(ninguno)"}`)
      }
    }

    if (nombreVariable) {
      // Es el entorno de ESTA máquina, no el de Vercel: no entra al veredicto.
      console.log(
        `  ${nombreVariable} en ESTE entorno (no es Vercel): ${e.variableDefinida ? "definida" : "vacía"}`,
      )
      console.log(`  usos via env   ${e.usosPorVariable} en los últimos 7 días (último: ${fecha(e.ultimoUsoPorVariable)})`)
    }

    console.log(`  ${e.seguroVaciar ? "✓" : "·"} ${e.veredicto}`)
    console.log("")
  }

  console.log("Cuando diga «seguro vaciar la variable»: vacíala en Vercel y redespliega.")
  console.log("Si algo falla, restáurala (el respaldo sigue en el código) y revoca la credencial.")
  console.log("")
}

main()
  .catch((error) => {
    console.error("\n✗ No se pudo leer el estado:", error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
