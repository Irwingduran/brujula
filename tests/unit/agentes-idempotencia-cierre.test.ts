// B-1 — Si el UPDATE que cierra la reserva falla DESPUÉS de que la acción ya
// corrió y respondió bien, lanzar sería lo peor de los dos mundos: el efecto
// hecho y el agente creyendo que falló, así que reintentaría y lo repetiría.
import { beforeEach, describe, expect, it, vi } from "vitest"

const crear = vi.fn()
const actualizar = vi.fn()
const buscar = vi.fn()
const borrar = vi.fn()

vi.mock("@/lib/prisma", () => ({
  prisma: {
    idempotenciaAgente: {
      create: (...a: unknown[]) => crear(...a),
      update: (...a: unknown[]) => actualizar(...a),
      findUnique: (...a: unknown[]) => buscar(...a),
      updateMany: vi.fn(async () => ({ count: 0 })),
      deleteMany: (...a: unknown[]) => borrar(...a),
    },
  },
}))

import { conIdempotencia } from "@/lib/agentes/core/idempotencia"

const contexto = { request_id: "req-1", agente: "lisboa" as const, accion: "borrador.crear", input: { a: 1 } }

beforeEach(() => {
  for (const m of [crear, actualizar, buscar, borrar]) m.mockReset()
  crear.mockResolvedValue({})
  actualizar.mockResolvedValue({})
  buscar.mockResolvedValue(null)
  borrar.mockResolvedValue({ count: 1 })
})

describe("cerrar la reserva", () => {
  it("en el camino normal, un solo UPDATE", async () => {
    const r = await conIdempotencia(contexto, async () => ({ status: 201, cuerpo: { id: "b1" } }))
    expect(r).toMatchObject({ status: 201, duplicado: false })
    expect(actualizar).toHaveBeenCalledTimes(1)
  })

  it("si el UPDATE falla una vez, reintenta y cierra bien", async () => {
    actualizar.mockRejectedValueOnce(new Error("se cayó la conexión"))
    const r = await conIdempotencia(contexto, async () => ({ status: 201, cuerpo: { id: "b1" } }))
    expect(r).toMatchObject({ status: 201, duplicado: false })
    expect(actualizar).toHaveBeenCalledTimes(2)
  })

  it("si falla las dos veces, devuelve la respuesta igual y lo grita en el log", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {})
    actualizar.mockRejectedValue(new Error("la base no responde"))

    // Lo que importa: NO lanza. La acción ya corrió y su respuesta es buena.
    const r = await conIdempotencia(contexto, async () => ({ status: 201, cuerpo: { id: "b1" } }))
    expect(r).toMatchObject({ status: 201, cuerpo: { id: "b1" }, duplicado: false })
    expect(actualizar).toHaveBeenCalledTimes(2)
    expect(error).toHaveBeenCalledTimes(1)
    // Y no se libera la reserva: la acción sí ocurrió.
    expect(borrar).not.toHaveBeenCalled()
    error.mockRestore()
  })

  it("una respuesta que no es 2xx libera la reserva, no la cierra", async () => {
    const r = await conIdempotencia(contexto, async () => ({ status: 422, cuerpo: { error: "x" } }))
    expect(r.status).toBe(422)
    expect(actualizar).not.toHaveBeenCalled()
    expect(borrar).toHaveBeenCalledTimes(1)
  })
})
