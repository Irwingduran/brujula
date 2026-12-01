import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
const mocks = vi.hoisted(() => ({
  visitaAgente: { findUnique: vi.fn(), update: vi.fn() },
  // Desde PR2 la autorización pasa por lib/agentes/core: busca la credencial
  // en la base (sin fila cae al token por variable, como antes) y deja
  // constancia en la bitácora.
  agenteCredencial: { findUnique: vi.fn(), update: vi.fn() },
  auditoriaAgente: { create: vi.fn() },
}))
vi.mock("@/lib/prisma", () => ({ prisma: mocks }))
vi.mock("@vercel/blob", () => ({ put: vi.fn(async (ruta: string) => ({ url: `https://blob.test/${ruta}` })) }))
import { POST as resultado } from "@/app/api/agente/visitas/[id]/resultado/route"
import { POST as capturas } from "@/app/api/agente/visitas/[id]/capturas/route"
import { depurarResultado, ResultadoAgenteSchema } from "@/lib/visitas/agente-resultado"

const ctx = { params: Promise.resolve({ id: "vx1" }) }
const TOKEN = "t0k3n"
const ev = (url = "https://maps.google.com/?cid=1", nota?: string, captura?: string | null) => ({ url, nota, captura })
const cuerpo = (extra: Record<string, unknown> = {}) => ({
  estado: "lista",
  duracion_s: 300,
  negocio_encontrado: { nombre: "Tacos El Güero", maps_url: "https://maps.google.com/?cid=1", confianza: "alta", telefonos: ["8112345678"] },
  criterios: {
    m_ficha: { opcion: 1, evidencia: ev() },
    m_resenas: { opcion: 2, evidencia: ev(undefined, "48 reseñas") },
    w_tiene: { opcion: 1, evidencia: ev("https://tacoselguero.mx") },
  },
  competidor: "Tacos Orinoco",
  mensaje: "No probado",
  notas: "Instagram pide login.",
  errores: ["instagram: muro de inicio de sesión"],
  ...extra,
})
const post = (body: unknown, token: string | null = TOKEN) =>
  new Request("http://localhost/api/agente/visitas/vx1/resultado", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: typeof body === "string" ? body : JSON.stringify(body),
  })

beforeEach(() => {
  vi.resetAllMocks()
  process.env.AGENTE_VISITAS_TOKEN = TOKEN
  mocks.visitaAgente.findUnique.mockResolvedValue({ id: "vx1", estado: "en_curso", recibido_at: null, capturas: null })
  mocks.visitaAgente.update.mockResolvedValue({})
})
afterEach(() => {
  delete process.env.AGENTE_VISITAS_TOKEN
  delete process.env.BLOB_READ_WRITE_TOKEN
})

describe("reglas de depuración", () => {
  it("descarta sin evidencia, índice inválido, criterio desconocido y c_stand; omitido = no revisado", () => {
    const r = ResultadoAgenteSchema.parse(cuerpo({
      criterios: {
        m_ficha: { opcion: 1, evidencia: ev() },
        w_tiene: { opcion: 0, evidencia: { nota: "no tiene" } },
        m_resenas: { opcion: 7, evidencia: ev() },
        inventado: { opcion: 0, evidencia: ev() },
        c_stand: { opcion: 0, evidencia: ev() },
      },
      mensaje: "lo que sea",
    }))
    const d = depurarResultado(r)
    expect(d.criterios).toEqual({ m_ficha: 1 })
    expect(d.descartados).toEqual([
      { id: "w_tiene", motivo: "sin evidencia (url)" },
      { id: "m_resenas", motivo: "opción 7 no existe (0–2)" },
      { id: "inventado", motivo: "criterio desconocido" },
    ])
    expect(d.mensaje).toBe("No probado")
    expect(d.criterios).not.toHaveProperty("r_tiene")
  })
  it("casa la captura por nombre de archivo o por criterio cuando no es URL", () => {
    const subidas = [
      { criterio: "m_ficha", url: "https://blob.test/1.png", nombre: "ficha.png", bytes: 10, subida_at: "x" },
      { criterio: null, url: "https://blob.test/2.png", nombre: "sitio.png", bytes: 10, subida_at: "x" },
    ]
    const r = ResultadoAgenteSchema.parse(cuerpo({
      criterios: {
        m_ficha: { opcion: 1, evidencia: ev(undefined, undefined, null) },
        w_tiene: { opcion: 1, evidencia: ev("https://tacoselguero.mx", undefined, "sitio.png") },
        w_contacto: { opcion: 0, evidencia: ev("https://tacoselguero.mx", undefined, "https://otro.test/c.png") },
      },
    }))
    const d = depurarResultado(r, subidas)
    expect(d.evidencia.m_ficha.captura).toBe("https://blob.test/1.png")
    expect(d.evidencia.w_tiene.captura).toBe("https://blob.test/2.png")
    expect(d.evidencia.w_contacto.captura).toBe("https://otro.test/c.png")
  })
})

describe("POST resultado", () => {
  it("rechaza sin token, con token malo y sin token configurado", async () => {
    expect((await resultado(post(cuerpo(), null), ctx)).status).toBe(401)
    expect((await resultado(post(cuerpo(), "otro"), ctx)).status).toBe(401)
    delete process.env.AGENTE_VISITAS_TOKEN
    expect((await resultado(post(cuerpo()), ctx)).status).toBe(401)
    expect(mocks.visitaAgente.findUnique).not.toHaveBeenCalled()
  })
  it("guarda lista con lo depurado y responde lo descartado", async () => {
    const res = await resultado(post(cuerpo()), ctx)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, estado: "lista", revisados: 3, descartados: [] })
    const data = mocks.visitaAgente.update.mock.calls[0][0].data
    expect(data.estado).toBe("lista")
    expect(data.recibido_at).toBeInstanceOf(Date)
    expect(data.criterios).toEqual({ m_ficha: 1, m_resenas: 2, w_tiene: 1 })
    expect(data.evidencia.m_resenas).toEqual({ url: "https://maps.google.com/?cid=1", captura: null, nota: "48 reseñas" })
    expect(data.confianza).toBe("alta")
    expect(data.negocio_encontrado.telefonos).toEqual(["8112345678"])
    expect(data.resultado_raw.criterios.m_ficha.opcion).toBe(1)
  })
  it("fallida sin criterios también se acepta", async () => {
    const res = await resultado(post({ estado: "fallida", errores: ["no se encontró el negocio"] }), ctx)
    expect(res.status).toBe(200)
    expect(mocks.visitaAgente.update.mock.calls[0][0].data).toMatchObject({ estado: "fallida", criterios: {}, errores: ["no se encontró el negocio"], mensaje: "No probado" })
  })
  it("404 si la visita no existe, 409 si ya tenía resultado, 422 si el cuerpo no cuadra", async () => {
    mocks.visitaAgente.findUnique.mockResolvedValueOnce(null)
    expect((await resultado(post(cuerpo()), ctx)).status).toBe(404)
    mocks.visitaAgente.findUnique.mockResolvedValueOnce({ id: "vx1", estado: "lista", recibido_at: new Date(), capturas: null })
    expect((await resultado(post(cuerpo()), ctx)).status).toBe(409)
    expect((await resultado(post(cuerpo({ estado: "completa" })), ctx)).status).toBe(422)
    expect((await resultado(post("{no es json"), ctx)).status).toBe(422)
    expect(mocks.visitaAgente.update).not.toHaveBeenCalled()
  })
})

describe("POST capturas", () => {
  const subir = (archivo: File | null, criterio?: string) => {
    const form = new FormData()
    if (archivo) form.set("archivo", archivo)
    if (criterio) form.set("criterio", criterio)
    return new Request("http://localhost/api/agente/visitas/vx1/capturas", { method: "POST", headers: { Authorization: `Bearer ${TOKEN}` }, body: form })
  }
  it("503 sin Blob configurado; con Blob sube, guarda y devuelve la URL", async () => {
    expect((await capturas(subir(new File(["x"], "ficha.png", { type: "image/png" }), "m_ficha"), ctx)).status).toBe(503)
    process.env.BLOB_READ_WRITE_TOKEN = "blob"
    const res = await capturas(subir(new File(["x"], "ficha.png", { type: "image/png" }), "m_ficha"), ctx)
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json).toMatchObject({ criterio: "m_ficha", nombre: "ficha.png" })
    expect(json.url).toMatch(/^https:\/\/blob\.test\/visitas\/vx1\/1-m_ficha\.png$/)
    expect(mocks.visitaAgente.update.mock.calls[0][0].data.capturas).toEqual([expect.objectContaining({ criterio: "m_ficha", url: json.url, nombre: "ficha.png", bytes: 1 })])
  })
  it("rechaza tipo no permitido y tamaño excedido", async () => {
    process.env.BLOB_READ_WRITE_TOKEN = "blob"
    expect((await capturas(subir(new File(["x"], "a.gif", { type: "image/gif" })), ctx)).status).toBe(422)
    const grande = new File([new Uint8Array(2 * 1024 * 1024 + 1)], "g.png", { type: "image/png" })
    expect((await capturas(subir(grande), ctx)).status).toBe(422)
    expect((await capturas(subir(null), ctx)).status).toBe(422)
  })
})
