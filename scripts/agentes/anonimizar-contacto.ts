// Atiende una solicitud de baja: anonimiza el contacto sin borrar la
// constancia de consentimiento y de baja.
//
//   pnpm agentes:anonimizar-contacto <id> --solicitado-por="<rótulo o folio>"
//   pnpm agentes:anonimizar-contacto <id> --solicitado-por="..." --aplicar
//   pnpm agentes:anonimizar-contacto <id> --solicitado-por="..." --aplicar --incluir-eventos
//
// Ensayo por defecto: cuenta lo que haría y no escribe nada.
//
// OJO: con --aplicar, lo que se borra NO se puede recuperar. Es su propósito.
// Nunca imprime datos personales: solo el id, conteos y el resultado.
import { anonimizarContacto, ensayoDeBaja } from "../../lib/agentes/baja"
import { prisma } from "../../lib/prisma"

function argumento(nombre: string) {
  const prefijo = `--${nombre}=`
  const con = process.argv.find((a) => a.startsWith(prefijo))
  if (con) return con.slice(prefijo.length).replace(/^["']|["']$/g, "")
  const i = process.argv.indexOf(`--${nombre}`)
  return i !== -1 ? process.argv[i + 1] : undefined
}

async function main() {
  const id = process.argv[2]
  const aplicar = process.argv.includes("--aplicar")
  const incluirEventos = process.argv.includes("--incluir-eventos")
  const solicitadoPor = argumento("solicitado-por")

  if (!id || id.startsWith("--")) {
    console.error('\nUso: pnpm agentes:anonimizar-contacto <id> --solicitado-por="<rótulo>" [--aplicar] [--incluir-eventos]\n')
    process.exit(1)
  }
  if (aplicar && !solicitadoPor?.trim()) {
    console.error("\n✗ Falta --solicitado-por: un rótulo o folio de la solicitud, nunca un dato del cliente.\n")
    process.exit(1)
  }

  const resumen = aplicar
    ? await anonimizarContacto(id, { solicitadoPor: solicitadoPor!, neutralizarEventos: incluirEventos })
    : await ensayoDeBaja(id, { neutralizarEventos: incluirEventos })

  console.log("")
  console.log(aplicar ? "  APLICADO" : "  ENSAYO (no se escribió nada; agrega --aplicar)")
  console.log(`  contacto                       ${id}`)
  console.log("  ────────────────────────────────────────────")

  if (resumen.yaAnonimizado) {
    if (resumen.eventosNeutralizados > 0) {
      console.log(
        aplicar
          ? `  Ya estaba anonimizado. Se neutralizó el historial: ${resumen.eventosNeutralizados} eventos.`
          : `  Ya estaba anonimizado, pero el historial sigue con datos: ${resumen.eventosNeutralizados} eventos por neutralizar.`,
      )
    } else {
      console.log("  Ya estaba anonimizado: no hay nada que hacer.")
      if (!incluirEventos) {
        console.log("  (si el historial todavía tiene datos, prueba con --incluir-eventos)")
      }
    }
    console.log("")
    return
  }

  console.log(`  Permisos por revocar           ${resumen.consentimientosRevocados}`)
  console.log(`  Permisos del lead por revocar  ${resumen.consentimientosDelLeadRevocados}`)
  console.log(`  Borradores                     ${resumen.borradores}`)
  console.log(`  Tareas                         ${resumen.tareas}`)
  console.log(`  Señales                        ${resumen.senales}`)
  console.log(
    `  Eventos del historial          ${resumen.eventosNeutralizados}` +
      (incluirEventos ? " (se neutralizan)" : " (NO se tocan; usa --incluir-eventos)"),
  )
  console.log("")
  if (!aplicar) {
    console.log("  Con --aplicar, lo que se borra no se puede recuperar.")
  } else {
    console.log("  Listo. La constancia de consentimiento y de baja se conservó.")
    console.log("  Los datos del Lead ligado y de la WizardSession NO se tocaron.")
  }
  console.log("")
}

main()
  .catch((error) => {
    console.error("\n✗ No se pudo completar la baja:", error instanceof Error ? error.message : error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
