import { NextResponse } from "next/server"

/**
 * Traduce el resultado de las fachadas de Kioto y Estocolmo a su respuesta.
 *
 * Los cuerpos son los de siempre: el 401 sigue siendo exactamente
 * `{ error: "No autorizado" }`, que es parte del contrato acordado con ellos.
 * El 429 es el único código nuevo que pueden recibir, y solo ante abuso (cupo
 * por IP) o con AGENTES_LIMITE_MODO=bloquear.
 */
export function respuestaDeFachada(resultado: "no_autorizado" | { limite: number }) {
  if (resultado === "no_autorizado") {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }
  return NextResponse.json(
    { error: "Demasiadas solicitudes" },
    { status: 429, headers: { "Retry-After": String(resultado.limite) } },
  )
}
