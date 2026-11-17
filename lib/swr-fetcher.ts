/**
 * Fetcher único para useSWR en el admin.
 *
 * Lanza cuando el API no responde 2xx, con el `error` que mande el servidor.
 * Antes cada pantalla tenía su propio `fetch(url).then(r => r.json())`, que
 * devolvía `{ error: "..." }` como si fuera el dato: el pipeline hacía
 * `.filter` sobre ese objeto y se caía en blanco (16 nov 2026, migración
 * pendiente). Con esto `error` siempre existe en el hook y la pantalla
 * decide qué mostrar; Sentry recibe el fallo del navegador y el del servidor.
 */
export class ErrorDeApi extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly url: string
  ) {
    super(message)
    this.name = "ErrorDeApi"
  }
}

export async function fetcher<T = unknown>(url: string): Promise<T> {
  const r = await fetch(url)
  if (!r.ok) {
    let mensaje = `El servidor respondió ${r.status}`
    try {
      const cuerpo = await r.json()
      if (typeof cuerpo?.error === "string") mensaje = cuerpo.error
    } catch {
      // sin cuerpo JSON: se queda el mensaje con el status
    }
    throw new ErrorDeApi(mensaje, r.status, url)
  }
  return r.json()
}
