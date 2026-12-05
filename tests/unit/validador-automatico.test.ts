import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  ajuste: { findUnique: vi.fn(), upsert: vi.fn() },
  lead: { findUnique: vi.fn() },
  validacion: { create: vi.fn(), update: vi.fn() },
}))
vi.mock("@/lib/prisma", () => ({ prisma: mocks }))
import { encargarSiProcede } from "@/lib/validador/encargar"

const SINTOMA = {
  sintomaId: "procesos_manuales",
  score: 5,
  evidencia: "Inventario en Excel y WhatsApp.",
  evidenceIds: ["wizard.paso1"],
  confidence: "alta",
}

/** Lead como lo lee la guarda (primera consulta) y el payload (segunda). */
const leadParaGuardas = (extra: Partial<Record<string, unknown>> = {}) => ({
  sintomas_json: [SINTOMA],
  visitas_agente: [{ id: "va1" }],
  validaciones: [],
  ...extra,
})
const leadParaPayload = {
  id: "lead1",
  created_at: new Date("2026-11-22T10:00:00Z"),
  sintomas_json: [SINTOMA],
  url_sitio: "",
  website_analisis: null,
  visita: null,
  visitas_agente: [{ criterios: { w_tiene: 1 }, evidencia: null, mensaje: null, recibido_at: new Date() }],
}

const fetchMock = vi.fn()
beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal("fetch", fetchMock)
  // El interruptor sin fila guardada = prendido (nace automático).
  mocks.ajuste.findUnique.mockResolvedValue(null)
  mocks.validacion.create.mockResolvedValue({ id: "val1" })
  mocks.validacion.update.mockResolvedValue({})
  fetchMock.mockResolvedValue({ ok: true, status: 200 })
  process.env.VALIDADOR_WEBHOOK_URL = "https://valente.test/hook"
  process.env.VALIDADOR_WEBHOOK_KEY = "clave"
})
afterEach(() => {
  vi.unstubAllGlobals()
  delete process.env.VALIDADOR_WEBHOOK_URL
  delete process.env.VALIDADOR_WEBHOOK_KEY
})

describe("encargo automático a Estocolmo", () => {
  it("con el interruptor apagado no toca nada", async () => {
    mocks.ajuste.findUnique.mockResolvedValue({ valor: "0" })
    const r = await encargarSiProcede("lead1")
    expect(r.encargado).toBe(false)
    expect(mocks.lead.findUnique).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("sin visita del agente recibida no encarga (la mirada por reglas sola no basta)", async () => {
    mocks.lead.findUnique.mockResolvedValue(leadParaGuardas({ visitas_agente: [] }))
    const r = await encargarSiProcede("lead1")
    expect(r).toMatchObject({ encargado: false, motivo: "sin visita del agente recibida" })
    expect(mocks.validacion.create).not.toHaveBeenCalled()
  })

  it("sin diagnóstico interno todavía no encarga", async () => {
    mocks.lead.findUnique.mockResolvedValue(leadParaGuardas({ sintomas_json: null }))
    const r = await encargarSiProcede("lead1")
    expect(r).toMatchObject({ encargado: false, motivo: "sin diagnóstico interno todavía" })
  })

  it("con una validación viva no duplica", async () => {
    mocks.lead.findUnique.mockResolvedValue(leadParaGuardas({ validaciones: [{ id: "previa" }] }))
    const r = await encargarSiProcede("lead1")
    expect(r).toMatchObject({ encargado: false, motivo: "ya hay una validación viva" })
    expect(mocks.validacion.create).not.toHaveBeenCalled()
  })

  it("con los dos lados y sin validación viva, encarga y envía", async () => {
    mocks.lead.findUnique
      .mockResolvedValueOnce(leadParaGuardas())
      .mockResolvedValueOnce(leadParaPayload)
    const r = await encargarSiProcede("lead1")
    expect(r.encargado).toBe(true)
    expect(mocks.validacion.create).toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalledWith(
      "https://valente.test/hook",
      expect.objectContaining({ method: "POST" }),
    )
    // Quedó marcada como enviada.
    const updates = mocks.validacion.update.mock.calls.map(([args]) => args)
    expect(updates.some((u) => u.data?.estado === "enviada")).toBe(true)
  })

  it("si el envío falla, la validación queda fallida con el porqué", async () => {
    mocks.lead.findUnique
      .mockResolvedValueOnce(leadParaGuardas())
      .mockResolvedValueOnce(leadParaPayload)
    fetchMock.mockResolvedValue({ ok: false, status: 500, text: () => Promise.resolve("se cayó") })
    const r = await encargarSiProcede("lead1")
    expect(r.encargado).toBe(true)
    const updates = mocks.validacion.update.mock.calls.map(([args]) => args)
    expect(updates.some((u) => u.data?.estado === "fallida")).toBe(true)
  })
})
