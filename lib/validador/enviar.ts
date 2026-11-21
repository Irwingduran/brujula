import type { PayloadValidador } from "@/lib/validador/contrato"

/**
 * Envío al webhook del validador. La URL y la llave las genera Valente al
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

  const control = new AbortController()
  const corte = setTimeout(() => control.abort(), timeoutMs)
  try {
    const respuesta = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify(payload),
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
