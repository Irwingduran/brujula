"use client"

import { useEffect } from "react"

/** Canjea el token visible en el enlace por la cookie httpOnly de Fase 2A. */
export function ResultAccessInitializer({ token }: { token: string }) {
  useEffect(() => {
    void fetch("/api/result-access", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
  }, [token])

  return null
}
