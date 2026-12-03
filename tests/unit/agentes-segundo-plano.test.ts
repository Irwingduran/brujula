// B1 — `after()` de next/server lanza fuera de una petición, y el núcleo se
// usa también desde scripts y desde pruebas que llaman las funciones directo.
// El helper tiene que funcionar en los dos mundos y nunca tumbar a quien lo
// encargó.
import { describe, expect, it, vi } from "vitest"
import { despuesDeResponder } from "@/lib/agentes/core/segundo-plano"

describe("despuesDeResponder", () => {
  it("fuera de una petición no lanza y corre la tarea", async () => {
    const tarea = vi.fn(async () => {})
    expect(() => despuesDeResponder(tarea)).not.toThrow()
    await new Promise((listo) => setTimeout(listo, 10))
    expect(tarea).toHaveBeenCalledTimes(1)
  })

  it("si la tarea falla, el error se queda en el log y no se propaga", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    expect(() => despuesDeResponder(async () => { throw new Error("falló la bitácora") })).not.toThrow()
    await new Promise((listo) => setTimeout(listo, 10))
    expect(error).toHaveBeenCalled()
    error.mockRestore()
  })
})
