import { prisma } from "@/lib/prisma"
import type { Prisma } from "@prisma/client"
import { enviarAValidador, validadorConfigurado } from "@/lib/validador/enviar"
import type { PayloadValidador } from "@/lib/validador/contrato"

/**
 * Reintento de validaciones varadas. Dos caminos llegan aquí:
 * - El sondeo de la pantalla de espera (faseDiagnostico): reintenta mientras
 *   alguien está mirando, que es cuando más urge.
 * - El cron diario: barre las que nadie está mirando.
 *
 * Una validación está varada si quedó `pendiente` sin enviarse (el proceso
 * murió entre crear y mandar, como el crash de migración del 22 nov) o si el
 * envío falló (`fallida`). Nunca se reintenta una que ya tiene resultado.
 */
export const MAX_INTENTOS = 3

export function esReintentable(v: { estado: string; intentos: number; enviado_at: Date | null }): boolean {
  if (v.intentos >= MAX_INTENTOS) return false
  return v.estado === "fallida" || (v.estado === "pendiente" && !v.enviado_at)
}

/**
 * Reintenta UNA validación. El updateMany condicionado a (id, intentos,
 * estado) es el candado: de dos sondeos concurrentes sólo uno incrementa y
 * envía; el otro recibe "omitida". El payload guardado se reenvía con el id
 * de la fila (la variante varada del 22 nov quedó con id vacío dentro).
 */
export async function reintentarValidacion(v: {
  id: string
  intentos: number
  estado: string
  enviado: unknown
}): Promise<"enviada" | "fallida" | "omitida"> {
  if (!validadorConfigurado()) return "omitida"

  const claim = await prisma.validacion.updateMany({
    where: { id: v.id, intentos: v.intentos, estado: v.estado, recibido_at: null },
    data: { intentos: { increment: 1 } },
  })
  if (claim.count !== 1) return "omitida"

  const payload = { ...(v.enviado as PayloadValidador), id: v.id }
  const envio = await enviarAValidador(payload)
  await prisma.validacion.update({
    where: { id: v.id },
    data: envio.ok
      ? { estado: "enviada", enviado_at: new Date(), enviado: payload as unknown as Prisma.InputJsonValue }
      : { estado: "fallida", errores: [envio.error ?? "error desconocido"] },
  })
  console.info(`[validador] reintento ${v.id} (#${v.intentos + 1}): ${envio.ok ? "enviada" : `falló: ${envio.error}`}`)
  return envio.ok ? "enviada" : "fallida"
}

/** Barrido para el cron: varadas de los últimos 7 días, de a 20 por corrida. */
export async function reintentarValidacionesVaradas(): Promise<{ reenviadas: number; fallidas: number; omitidas: number }> {
  const varadas = await prisma.validacion.findMany({
    where: {
      recibido_at: null,
      intentos: { lt: MAX_INTENTOS },
      created_at: { gte: new Date(Date.now() - 7 * 24 * 3600 * 1000) },
      OR: [{ estado: "fallida" }, { estado: "pendiente", enviado_at: null }],
    },
    orderBy: { created_at: "asc" },
    take: 20,
    select: { id: true, intentos: true, estado: true, enviado: true },
  })

  const cuentas = { reenviadas: 0, fallidas: 0, omitidas: 0 }
  for (const v of varadas) {
    const r = await reintentarValidacion(v)
    if (r === "enviada") cuentas.reenviadas += 1
    else if (r === "fallida") cuentas.fallidas += 1
    else cuentas.omitidas += 1
  }
  return cuentas
}
