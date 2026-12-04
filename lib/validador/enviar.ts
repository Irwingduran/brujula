import { createHash } from "node:crypto"
import type { PayloadValidador } from "@/lib/validador/contrato"

/**
 * Envío al webhook del validador. La URL y la llave las genera Estocolmo al
 * crear su rutina y viven en Vercel (VALIDADOR_WEBHOOK_URL,
 * VALIDADOR_WEBHOOK_KEY); sin las dos no se manda nada y se dice por qué, en
 * vez de fallar con un error de red.
 */
export function validadorConfigurado(): boolean {
  return Boolean(process.env.VALIDADOR_WEBHOOK_URL && process.env.VALIDADOR_WEBHOOK_KEY)
}

export interface EnvioResultado {
  ok: boolean
  status?: number
  error?: string
}

export async function enviarAValidador(payload: PayloadValidador, timeoutMs = 15_000): Promise<EnvioResultado> {
  const url = process.env.VALIDADOR_WEBHOOK_URL
  const key = process.env.VALIDADOR_WEBHOOK_KEY
  if (!url || !key) return { ok: false, error: "VALIDADOR_WEBHOOK_URL o VALIDADOR_WEBHOOK_KEY sin configurar" }

  // La huella del cuerpo EXACTO que sale (un solo stringify del objeto
  // completo, aquí y en ningún otro lado): cuando Estocolmo reporte un payload
  // «truncado», bytes y SHA-256 de las dos orillas zanjan de qué lado se
  // cortó. Los dos reportes de nov 2026 resultaron recortes de SU plataforma
  // sobre cadenas largas; esta línea es el árbitro permanente.
  const cuerpo = JSON.stringify(payload)
  const huella = createHash("sha256").update(cuerpo).digest("hex")
  console.info(`[validador] envío ${payload.id}: ${Buffer.byteLength(cuerpo)} bytes, sha256 ${huella}`)

  const control = new AbortController()
  const corte = setTimeout(() => control.abort(), timeoutMs)
  try {
    const respuesta = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: cuerpo,
      signal: control.signal,
    })
    if (!respuesta.ok) {
      const cuerpo = await respuesta.text().catch(() => "")
      return { ok: false, status: respuesta.status, error: cuerpo.slice(0, 300) || `HTTP ${respuesta.status}` }
    }
    return { ok: true, status: respuesta.status }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  } finally {
    clearTimeout(corte)
  }
}
