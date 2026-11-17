"use client"

import { useEffect } from "react"
import * as Sentry from "@sentry/nextjs"

/**
 * Último recurso: sólo se muestra cuando falla el propio layout raíz, así
 * que no puede usar componentes ni estilos globales de la app. Reporta a
 * Sentry y ofrece recargar.
 */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error)
  }, [error])

  return (
    <html lang="es">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0, background: "#fafafa", color: "#1a1a1a" }}>
        <main style={{ maxWidth: 480, margin: "0 auto", padding: "25vh 1.5rem", textAlign: "center" }}>
          <h1 style={{ fontSize: "1.75rem", margin: 0 }}>Algo falló de nuestro lado</h1>
          <p style={{ color: "#555", marginTop: "0.75rem" }}>
            Ya nos llegó el aviso. Recarga la página; si sigue igual, vuelve en unos minutos.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              marginTop: "2rem",
              padding: "0.75rem 1.5rem",
              borderRadius: 12,
              border: 0,
              background: "#6d28d9",
              color: "#fff",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Recargar
          </button>
        </main>
      </body>
    </html>
  )
}
