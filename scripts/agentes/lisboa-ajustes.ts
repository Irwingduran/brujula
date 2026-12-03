// Mira y cambia los ajustes de Lisboa sin pasar por el panel, que todavía no
// existe (es el PR5).
//
//   pnpm agentes:lisboa-ajustes                       # solo mira
//   pnpm agentes:lisboa-ajustes --activa=1
//   pnpm agentes:lisboa-ajustes --firmante="Equipo Brújula"
//   pnpm agentes:lisboa-ajustes --trato=usted --tope=4
//
// Nunca imprime datos de clientes: solo estos cuatro ajustes.
//
// OJO: `--activa=1` deja que Lisboa escriba borradores dirigidos a clientes
// reales. Cuándo se prende en producción lo decide el dueño.
import { TRATOS } from "../../lib/agentes/estados"
import {
  FIRMANTE_MENSAJES,
  LISBOA_ACTIVA,
  TOPE_SIN_RESPUESTA,
  TRATO_POR_DEFECTO,
  fijarAjuste,
  firmante,
  lisboaActiva,
  topeSinRespuesta,
  tratoPorDefecto,
} from "../../lib/ajustes"
import { prisma } from "../../lib/prisma"

function argumento(nombre: string) {
  const prefijo = `--${nombre}=`
  const con = process.argv.find((a) => a.startsWith(prefijo))
  return con?.slice(prefijo.length).replace(/^["']|["']$/g, "")
}

async function mostrar() {
  console.log("")
  console.log("  Ajustes de Lisboa")
  console.log("  ────────────────────────────────────────────")
  console.log(`  ${LISBOA_ACTIVA.padEnd(28)} ${(await lisboaActiva()) ? "1 (prendida)" : "0 (apagada)"}`)
  console.log(`  ${FIRMANTE_MENSAJES.padEnd(28)} ${await firmante()}`)
  console.log(`  ${TRATO_POR_DEFECTO.padEnd(28)} ${await tratoPorDefecto()}`)
  console.log(`  ${TOPE_SIN_RESPUESTA.padEnd(28)} ${await topeSinRespuesta()}`)
  console.log("")
}

async function main() {
  const activa = argumento("activa")
  const nuevoFirmante = argumento("firmante")
  const trato = argumento("trato")
  const tope = argumento("tope")

  if (activa === undefined && nuevoFirmante === undefined && trato === undefined && tope === undefined) {
    await mostrar()
    console.log("  Para cambiarlos: --activa=0|1  --firmante=\"...\"  --trato=tu|usted  --tope=N")
    console.log("")
    return
  }

  if (activa !== undefined) {
    if (activa !== "0" && activa !== "1") {
      console.error("\n✗ --activa solo acepta 0 o 1.\n")
      process.exit(1)
    }
    await fijarAjuste(LISBOA_ACTIVA, activa)
    if (activa === "1") {
      console.log("\n⚠ Lisboa queda PRENDIDA: su API acepta borradores dirigidos a clientes reales.")
      console.log("  Nada se envía solo; el dueño sigue aprobando y mandando a mano.")
    }
  }

  if (nuevoFirmante !== undefined) await fijarAjuste(FIRMANTE_MENSAJES, nuevoFirmante.trim())

  if (trato !== undefined) {
    if (!(TRATOS as readonly string[]).includes(trato)) {
      console.error(`\n✗ --trato solo acepta: ${TRATOS.join(" o ")}.\n`)
      process.exit(1)
    }
    await fijarAjuste(TRATO_POR_DEFECTO, trato)
  }

  if (tope !== undefined) {
    const n = Number(tope)
    if (!Number.isInteger(n) || n < 1 || n > 10) {
      console.error("\n✗ --tope solo acepta un entero de 1 a 10.\n")
      process.exit(1)
    }
    await fijarAjuste(TOPE_SIN_RESPUESTA, tope)
  }

  await mostrar()
}

main()
  .catch((error) => {
    console.error("\n✗ No se pudo leer o cambiar los ajustes:", error instanceof Error ? error.message : error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
