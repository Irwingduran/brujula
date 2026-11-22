import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { WizardData } from "@/lib/types"
const mocks = vi.hoisted(() => ({
  visitaAgente: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn(), findMany: vi.fn() },
}))
vi.mock("@/lib/prisma", () => ({ prisma: mocks }))
import { armarEntradaVisita, encargarVisitaDesdeSesion, enviarWebhook, reintentarVisitasAgente } from "@/lib/visitas/agente"
import { parseOrigenFromSearch } from "@/lib/origen"

const step1 = (extra: Partial<NonNullable<WizardData["step1"]>> = {}) => ({
  step1: {
    nombre: "Ana", industria: "restaurantes", tamano_empresa: "1-5", dolores_principales: [], herramientas_actuales: [],
    nombre_negocio: " Tacos El Güero ", ciudad: "Monterrey", que_vende: "tacos de trompo", url_sitio: "https://tacoselguero.mx",
    ...extra,
  },
} as unknown as WizardData)

const fetchMock = vi.fn()
beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal("fetch", fetchMock)
  process.env.AGENTE_WEBHOOK_URL = "https://agente.test/hook"
  process.env.AGENTE_WEBHOOK_KEY = "clave"
  mocks.visitaAgente.create.mockResolvedValue({ id: "vx1", limite_minutos: 10 })
  mocks.visitaAgente.update.mockResolvedValue({ intentos: 1 })
  // Por omisión no hay ninguna visita previa del mismo negocio.
  mocks.visitaAgente.findMany.mockResolvedValue([])
})
afterEach(() => {
  vi.unstubAllGlobals()
  delete process.env.AGENTE_WEBHOOK_URL
  delete process.env.AGENTE_WEBHOOK_KEY
})

describe("entrada de la visita por fuera", () => {
  it("arma el JSON del agente con lo del paso 1, recortado", () => {
    expect(armarEntradaVisita(step1())).toEqual({
      negocio: "Tacos El Güero", ciudad: "Monterrey", vende: "tacos de trompo", giro: "restaurantes", url: "https://tacoselguero.mx", red: null,
    })
  })
  it("usa industria_otra como giro cuando la industria es «otra»", () => {
    expect(armarEntradaVisita(step1({ industria: "otra", industria_otra: "vivero" }))?.giro).toBe("vivero")
  })
  it("sin nombre o ciudad no hay encargo", () => {
    expect(armarEntradaVisita(step1({ ciudad: "  " }))).toBeNull()
    expect(armarEntradaVisita(step1({ nombre_negocio: undefined }))).toBeNull()
    expect(armarEntradaVisita(null)).toBeNull()
  })
  it("?qa=1 queda en el origen y cualquier otro valor no", () => {
    expect(parseOrigenFromSearch("?qa=1&ref=landing")).toEqual({ ref: "landing", qa: true })
    expect(parseOrigenFromSearch("?qa=0")).toBeNull()
  })
})

describe("encargo al salir del paso 1", () => {
  it("crea la visita y manda el webhook con id, entrada y límite", async () => {
    mocks.visitaAgente.findFirst.mockResolvedValue(null)
    fetchMock.mockResolvedValue({ ok: true, status: 200 })
    await encargarVisitaDesdeSesion("ses1", step1(), false)
    expect(mocks.visitaAgente.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ sesion_id: "ses1", limite_minutos: 10 }) }))
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("https://agente.test/hook")
    expect(init.headers.Authorization).toBe("Bearer clave")
    expect(JSON.parse(init.body)).toEqual({
      id: "vx1", negocio: "Tacos El Güero", ciudad: "Monterrey", vende: "tacos de trompo", giro: "restaurantes", url: "https://tacoselguero.mx", red: null, limite_minutos: 10,
    })
    expect(mocks.visitaAgente.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "vx1" }, data: expect.objectContaining({ estado: "en_curso", intentos: { increment: 1 } }) }))
  })
  it("una sola visita por sesión", async () => {
    mocks.visitaAgente.findFirst.mockResolvedValue({ id: "ya" })
    await encargarVisitaDesdeSesion("ses1", step1(), false)
    expect(mocks.visitaAgente.create).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it("si el negocio ya tiene visita, no se encarga otra", async () => {
    // El caso del dueño que llega desde el enlace de su propia visita y llena
    // el wizard: escribe el mismo negocio y no hay nada que volver a mirar.
    mocks.visitaAgente.findFirst.mockResolvedValue(null)
    mocks.visitaAgente.findMany.mockResolvedValue([
      { id: "previa", entrada: { negocio: "tacos el güero", ciudad: "  MONTERREY " } },
    ])
    await encargarVisitaDesdeSesion("ses2", step1(), false)
    expect(mocks.visitaAgente.create).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it("el mismo negocio con un acento de diferencia tampoco se encarga", async () => {
    // Lo que pasó en producción: la visita se encargó a mano como «Cemitas La
    // Atomica» y la precarga del enlace trae el nombre que encontró Maps, con
    // acento. Comparar sin normalizar acentos costó una segunda visita.
    mocks.visitaAgente.findFirst.mockResolvedValue(null)
    mocks.visitaAgente.findMany.mockResolvedValue([
      { id: "previa", entrada: { negocio: "Cemitas La Atomica", ciudad: "Puebla", url: null } },
    ])
    await encargarVisitaDesdeSesion("ses2b", step1({ nombre_negocio: "Cemitas La Atómica", ciudad: "Puebla", url_sitio: "" }), false)
    expect(mocks.visitaAgente.create).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it("cuenta también el nombre que encontró el agente, no sólo el que se escribió", async () => {
    // `VisitaExterna.negocio` —y por tanto la precarga— sale de
    // `negocio_encontrado`, que puede no parecerse al que se encargó.
    mocks.visitaAgente.findFirst.mockResolvedValue(null)
    mocks.visitaAgente.findMany.mockResolvedValue([
      {
        id: "previa",
        entrada: { negocio: "cemitas de la 25 poniente", ciudad: "Puebla", url: null },
        negocio_encontrado: { nombre: "Cemitas La Atómica" },
      },
    ])
    await encargarVisitaDesdeSesion("ses2c", step1({ nombre_negocio: "Cemitas La Atomica", ciudad: "Puebla", url_sitio: "" }), false)
    expect(mocks.visitaAgente.create).not.toHaveBeenCalled()
  })
  it("mismo sitio es mismo negocio, aunque el nombre y la ciudad no coincidan", async () => {
    mocks.visitaAgente.findFirst.mockResolvedValue(null)
    mocks.visitaAgente.findMany.mockResolvedValue([
      { id: "previa", entrada: { negocio: "Taquería del Güero", ciudad: "Guadalupe", url: "http://www.tacoselguero.mx/contacto" } },
    ])
    await encargarVisitaDesdeSesion("ses2d", step1(), false)
    expect(mocks.visitaAgente.create).not.toHaveBeenCalled()
  })
  it("otro negocio en la misma ciudad sí se encarga", async () => {
    mocks.visitaAgente.findFirst.mockResolvedValue(null)
    mocks.visitaAgente.findMany.mockResolvedValue([
      { id: "previa", entrada: { negocio: "Otra Taquería", ciudad: "Monterrey" } },
    ])
    fetchMock.mockResolvedValue({ ok: true, status: 200 })
    await encargarVisitaDesdeSesion("ses3", step1(), false)
    expect(mocks.visitaAgente.create).toHaveBeenCalledTimes(1)
  })
  it("sesión QA o agente sin configurar: no toca la base ni la red", async () => {
    await encargarVisitaDesdeSesion("ses1", step1(), true)
    delete process.env.AGENTE_WEBHOOK_URL
    await encargarVisitaDesdeSesion("ses1", step1(), false)
    expect(mocks.visitaAgente.findFirst).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it("si el webhook falla, la visita queda pendiente con el intento contado", async () => {
    mocks.visitaAgente.findFirst.mockResolvedValue(null)
    fetchMock.mockRejectedValue(new Error("ECONNREFUSED"))
    await encargarVisitaDesdeSesion("ses1", step1(), false)
    expect(mocks.visitaAgente.update).toHaveBeenCalledWith(expect.objectContaining({ data: { intentos: { increment: 1 } } }))
    expect(mocks.visitaAgente.update).toHaveBeenCalledTimes(1)
  })
  it("al tercer intento fallido pasa a fallida con el motivo", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 503 })
    mocks.visitaAgente.update.mockResolvedValueOnce({ intentos: 3 })
    const ok = await enviarWebhook("vx1", armarEntradaVisita(step1())!, 10)
    expect(ok).toBe(false)
    expect(mocks.visitaAgente.update).toHaveBeenLastCalledWith(expect.objectContaining({ data: { estado: "fallida", errores: { push: "webhook: HTTP 503" } } }))
  })
})

describe("reintentos del cron", () => {
  it("reenvía las pendientes y las en curso vencidas, respeta las vigentes", async () => {
    const entrada = armarEntradaVisita(step1())!
    mocks.visitaAgente.findMany.mockResolvedValue([
      { id: "p", estado: "pendiente", entrada, limite_minutos: 10, enviado_at: null, created_at: new Date() },
      { id: "vigente", estado: "en_curso", entrada, limite_minutos: 10, enviado_at: new Date(), created_at: new Date() },
      { id: "vencida", estado: "en_curso", entrada, limite_minutos: 10, enviado_at: new Date(Date.now() - 11 * 60_000), created_at: new Date() },
    ])
    mocks.visitaAgente.updateMany.mockResolvedValue({ count: 0 })
    fetchMock.mockResolvedValue({ ok: true, status: 200 })
    const r = await reintentarVisitasAgente()
    expect(r).toEqual({ reenviadas: 2, fallidas: 0 })
    expect(fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body).id)).toEqual(["p", "vencida"])
  })
})
