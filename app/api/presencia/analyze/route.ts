import { NextResponse } from "next/server"
import { z } from "zod"
import { analizarPresencia } from "@/lib/presencia/google-places"
import { limitPresenciaAnalyze } from "@/lib/rate-limit"
import { getClientIp } from "@/lib/http/client-ip"

export const runtime = "nodejs"

const BodySchema = z.object({
  nombre_negocio: z.string().trim().min(1).max(120),
  ciudad: z.string().trim().min(1).max(80),
  que_vende: z.string().trim().max(120).optional(),
})

/**
 * Presencia exterior: cómo encuentra un cliente nuevo al negocio en Google.
 * Nunca devuelve error al wizard por fallas de Google: en ese caso responde
 * `google.status = "no_disponible"` y el diagnóstico continúa sin esta capa.
 */
export async function POST(request: Request) {
  const { success } = await limitPresenciaAnalyze(getClientIp(request))
  if (!success) {
    return NextResponse.json({ error: "Demasiados intentos. Espera un momento." }, { status: 429 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Cuerpo inválido" }, { status: 400 })
  }

  const parsed = BodySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Indica el nombre del negocio y la ciudad" }, { status: 400 })
  }

  const { nombre_negocio, ciudad, que_vende } = parsed.data
  const presencia = await analizarPresencia({
    nombre_negocio,
    ciudad,
    que_vende: que_vende || undefined,
  })

  return NextResponse.json(presencia)
}
