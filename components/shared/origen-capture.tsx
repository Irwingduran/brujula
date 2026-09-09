"use client"

import { useEffect } from "react"
import { parseOrigenFromSearch, saveOrigen } from "@/lib/origen"

/**
 * Guarda en localStorage los parámetros de atribución (?cupon=, ?v=, ?ref=)
 * con los que el visitante llegó, en cualquier página. Así el cupón del QR
 * sobrevive aunque entre por la landing y navegue después a /diagnostico.
 * No renderiza nada.
 */
export function OrigenCapture() {
  useEffect(() => {
    const origen = parseOrigenFromSearch(window.location.search)
    if (origen) saveOrigen(origen)
  }, [])
  return null
}
