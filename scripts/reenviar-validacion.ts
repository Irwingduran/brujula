/**
 * Reenvía a Estocolmo el payload GUARDADO de una validación existente, con el
 * MISMO id — para cuando él pide «reenvíame ese id» tras un problema de su
 * lado. No crea filas nuevas; sólo actualiza enviado_at/intentos y deja la
 * validación en `enviada` (apta para recibir su resultado).
 *
 *   npx tsx scripts/reenviar-validacion.ts <validacionId>
 *
 * Se niega si ya hay resultado (recibido_at): ese id ya no está libre.
 */
import { prisma } from "../lib/prisma"
import { enviarAValidador } from "../lib/validador/enviar"
import type { PayloadValidador } from "../lib/validador/contrato"

async function main() {
  const id = process.argv[2]
  if (!id) {
    console.error("Falta el id: npx tsx scripts/reenviar-validacion.ts <validacionId>")
    process.exit(1)
  }
  const v = await prisma.validacion.findUnique({
    where: { id },
    select: { enviado: true, estado: true, recibido_at: true, intentos: true },
  })
  if (!v) {
    console.error("Validación desconocida")
    process.exit(1)
  }
  if (v.recibido_at) {
    console.error(`Ya tiene resultado (estado «${v.estado}»); ese id ya no está libre.`)
    process.exit(1)
  }

  const payload = { ...(v.enviado as unknown as PayloadValidador), id }
  const envio = await enviarAValidador(payload)
  await prisma.validacion.update({
    where: { id },
    data: envio.ok
      ? { estado: "enviada", enviado_at: new Date(), intentos: { increment: 1 } }
      : { estado: "fallida", intentos: { increment: 1 }, errores: [envio.error ?? "error desconocido"] },
  })
  console.error(envio.ok ? `Reenviado (HTTP ${envio.status}).` : `Falló: ${envio.error}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
