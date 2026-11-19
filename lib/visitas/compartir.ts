import { prisma } from "@/lib/prisma"
import { createPublicAccess, type CanalEnvio } from "@/lib/public-result-access"
import { publicarVisita } from "@/lib/visitas/publicar"

/**
 * Compartir el diagnóstico de una visita por fuera: lo publica si hace falta y
 * acuña un enlace nuevo. Cada envío tiene su propio token y ninguno caduca, así
 * que mandarlo otra vez —o por otro canal— no invalida el que el negocio ya
 * tiene guardado.
 *
 * Vive en `lib/` a propósito: hoy lo llama el admin, y mañana lo puede llamar
 * el agente al terminar una visita sin duplicar nada.
 */

export function baseUrl() {
  return (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/$/, "")
}

export function urlVisita(token: string) {
  return `${baseUrl()}/visita/${encodeURIComponent(token)}`
}

export interface ResultadoCompartir {
  url: string
  token: string
  publicada: boolean
}

/**
 * @param visitaExternaId la visita a compartir
 * @param canal "manual" para copiar el enlace (no se marca como enviado)
 * @param destinatario a dónde se mandó, si aplica; queda registrado para medir
 */
export async function compartirVisita(
  visitaExternaId: string,
  canal: CanalEnvio = "manual",
  destinatario?: string | null,
): Promise<ResultadoCompartir> {
  const visita = await prisma.visitaExterna.findUnique({
    where: { id: visitaExternaId },
    select: { id: true, publicado_at: true },
  })
  if (!visita) throw new Error(`No existe la visita ${visitaExternaId}`)

  // Publicar es idempotente, pero sólo se hace sola la primera vez: republicar
  // es una decisión explícita, para no cambiar sin querer lo que el negocio ya
  // leyó cuando alguien sólo quería reenviar el enlace.
  const publicada = !visita.publicado_at
  if (publicada) await publicarVisita(visitaExternaId)

  const token = await createPublicAccess({ visitaExternaId }, { canal, destinatario })
  return { url: urlVisita(token), token, publicada }
}

/** Historial de envíos de una visita, para el admin: qué se mandó y qué se abrió. */
export async function enviosDeVisita(visitaExternaId: string) {
  return prisma.publicResultAccess.findMany({
    where: { visita_externa_id: visitaExternaId },
    orderBy: { created_at: "desc" },
    select: {
      id: true,
      canal: true,
      destinatario: true,
      created_at: true,
      enviado_at: true,
      primera_apertura_at: true,
      last_used_at: true,
      aperturas: true,
      revoked_at: true,
    },
  })
}
