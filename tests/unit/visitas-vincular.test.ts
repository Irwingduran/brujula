import { describe, expect, it } from "vitest"
import { cruzar, normalizar, normalizarCiudad } from "@/lib/visitas/vincular"

const lead = (extra: Partial<Parameters<typeof cruzar>[0]> = {}) => ({
  id: "l", email: "ana@gmail.com", url_sitio: "", visita_codigo: null, nombre_negocio: null, ciudad: null, ...extra,
})
const visita = (extra: Partial<Parameters<typeof cruzar>[1]> = {}) => ({
  id: "v", codigo_corto: "ORJKA", host: "reynagarza.com.mx", negocio: "Reyna Garza", ciudad: "Monterrey", ...extra,
})

describe("normalizar nombres de negocio y ciudades", () => {
  it("quita acentos, puntuación y razón social", () => {
    expect(normalizar("Reyna Garza, S.A. de C.V.")).toBe("reyna garza")
    expect(normalizar("  Vox Promocionales e Imprenta ")).toBe("vox promocionales e imprenta")
    expect(normalizar("Grupo MI")).toBe("mi")
    expect(normalizar("Padrón & Villalobos Contadores S.C.")).toBe("padron y villalobos contadores")
    expect(normalizar("Tacos El Güero")).toBe("tacos el guero")
  })
  it("ciudad: sólo la primera parte antes de la coma", () => {
    expect(normalizarCiudad("Monterrey, N.L.")).toBe("monterrey")
    expect(normalizarCiudad("San Pedro Garza García")).toBe("san pedro garza garcia")
    expect(normalizarCiudad(null)).toBe("")
  })
})

describe("cruzar lead con visita", () => {
  it("el código de la tarjeta manda", () => {
    expect(cruzar(lead({ visita_codigo: "orjka" }), visita())).toBe("codigo")
  })
  it("mismo dominio del sitio", () => {
    expect(cruzar(lead({ url_sitio: "https://www.reynagarza.com.mx/inicio" }), visita())).toBe("dominio")
  })
  it("nombre del negocio + ciudad, aunque el correo sea genérico y no haya sitio", () => {
    expect(cruzar(lead({ nombre_negocio: "reyna garza sa de cv", ciudad: "Monterrey, N.L." }), visita())).toBe("nombre")
  })
  it("mismo nombre en otra ciudad no vincula", () => {
    expect(cruzar(lead({ nombre_negocio: "Reyna Garza", ciudad: "Saltillo" }), visita())).toBeNull()
    expect(cruzar(lead({ nombre_negocio: "Reyna Garza", ciudad: "Monterrey" }), visita({ ciudad: null }))).toBeNull()
  })
  it("dominio del correo de empresa, al final", () => {
    expect(cruzar(lead({ email: "ventas@reynagarza.com.mx" }), visita())).toBe("email")
    expect(cruzar(lead({ email: "ventas@gmail.com" }), visita())).toBeNull()
  })
  it("sin host en la visita, el nombre sigue funcionando", () => {
    expect(cruzar(lead({ nombre_negocio: "Reyna Garza", ciudad: "Monterrey" }), visita({ host: null }))).toBe("nombre")
  })
})
