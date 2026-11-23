import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  validacion: { updateMany: vi.fn(), update: vi.fn(), findMany: vi.fn() },
}))
vi.mock("@/lib/prisma", () => ({ prisma: mocks }))
import { esReintentable, reintentarValidacion, reintentarValidacionesVaradas } from "@/lib/validador/reintentar"

const fetchMock = vi.fn()
beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal("fetch", fetchMock)
  process.env.VALIDADOR_WEBHOOK_URL = "https://valente.test/hook"
  process.env.VALIDADOR_WEBHOOK_KEY = "clave"
  mocks.validacion.updateMany.mockResolvedValue({ count: 1 })
  mocks.validacion.update.mockResolvedValue({})
  fetchMock.mockResolvedValue({ ok: true, status: 200 })
})
afterEach(() => {
  vi.unstubAllGlobals()
  delete process.env.VALIDADOR_WEBHOOK_URL
  delete process.env.VALIDADOR_WEBHOOK_KEY
})

describe("qué cuenta como varada", () => {
  it("pendiente sin enviar sí; pendiente ya enviada no", () => {
    expect(esReintentable({ estado: "pendiente", intentos: 0, enviado_at: null })).toBe(true)
    expect(esReintentable({ estado: "pendiente", intentos: 0, enviado_at: new Date() })).toBe(false)
  })
  it("fallida sí, hasta agotar los intentos", () => {
    expect(esReintentable({ estado: "fallida", intentos: 2, enviado_at: null })).toBe(true)
    expect(esReintentable({ estado: "fallida", intentos: 3, enviado_at: null })).toBe(false)
  })
  it("los estados con respuesta nunca se reintentan", () => {
    for (const estado of ["enviada", "en_espera", "recibida", "publicada", "rechazada"]) {
      expect(esReintentable({ estado, intentos: 0, enviado_at: null })).toBe(false)
    }
  })
})

describe("reintentarValidacion", () => {
  const varada = { id: "val1", intentos: 0, estado: "pendiente", enviado: { id: "", negocioId: "l1" } }

  it("envía el payload guardado con el id de la fila (el varado traía id vacío)", async () => {
    const r = await reintentarValidacion(varada)
    expect(r).toBe("enviada")
    const cuerpo = JSON.parse(fetchMock.mock.calls[0][1].body as string)
    expect(cuerpo.id).toBe("val1")
    const update = mocks.validacion.update.mock.calls[0][0]
    expect(update.data.estado).toBe("enviada")
  })

  it("si otro sondeo ganó el candado, no envía nada", async () => {
    mocks.validacion.updateMany.mockResolvedValue({ count: 0 })
    expect(await reintentarValidacion(varada)).toBe("omitida")
    expect(fetchMock).not.toHaveBeenCalled()
    expect(mocks.validacion.update).not.toHaveBeenCalled()
  })

  it("sin webhook configurado no toca nada", async () => {
    delete process.env.VALIDADOR_WEBHOOK_URL
    expect(await reintentarValidacion(varada)).toBe("omitida")
    expect(mocks.validacion.updateMany).not.toHaveBeenCalled()
  })

  it("si el envío falla, queda fallida con el porqué y el intento contado", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 502, text: () => Promise.resolve("bad gateway") })
    expect(await reintentarValidacion(varada)).toBe("fallida")
    const update = mocks.validacion.update.mock.calls[0][0]
    expect(update.data.estado).toBe("fallida")
    expect(update.data.errores[0]).toContain("bad gateway")
  })
})

describe("barrido del cron", () => {
  it("reintenta cada varada y cuenta los resultados", async () => {
    mocks.validacion.findMany.mockResolvedValue([
      { id: "a", intentos: 0, estado: "pendiente", enviado: {} },
      { id: "b", intentos: 1, estado: "fallida", enviado: {} },
    ])
    fetchMock
      .mockResolvedValueOnce({ ok: true, status: 200 })
      .mockResolvedValueOnce({ ok: false, status: 500, text: () => Promise.resolve("x") })
    expect(await reintentarValidacionesVaradas()).toEqual({ reenviadas: 1, fallidas: 1, omitidas: 0 })
  })
})
