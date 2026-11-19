import { describe, expect, it } from "vitest"
import { precargaDesdeVisita } from "@/lib/visitas/precarga"

const visita = (extra: Partial<Parameters<typeof precargaDesdeVisita>[0]> = {}) => ({
  negocio: "Adbee",
  ciudad: "Puebla",
  vende: "marketing digital",
  url: "https://adbee.mx",
  giro: null,
  ...extra,
})

describe("precarga del paso 1 desde una visita", () => {
  it("pasa los campos que la visita sí conoce", () => {
    expect(precargaDesdeVisita(visita())).toEqual({
      nombre_negocio: "Adbee",
      ciudad: "Puebla",
      que_vende: "marketing digital",
      url_sitio: "https://adbee.mx/",
    })
  })

  it("omite lo vacío en vez de mandar cadenas en blanco", () => {
    expect(precargaDesdeVisita(visita({ ciudad: "   ", vende: null, url: null }))).toEqual({
      nombre_negocio: "Adbee",
    })
  })

  it("recorta a los topes del esquema del wizard, más cortos que los de la visita", () => {
    const p = precargaDesdeVisita(
      visita({ negocio: "N".repeat(200), ciudad: "C".repeat(200), vende: "V".repeat(200) }),
    )
    // WizardStep1Schema: 120 / 80 / 120. Sin recortar, el envío daría 400.
    expect(p.nombre_negocio).toHaveLength(120)
    expect(p.ciudad).toHaveLength(80)
    expect(p.que_vende).toHaveLength(120)
  })

  it("descarta una URL que el wizard rechazaría", () => {
    // El esquema exige URL absoluta; la visita la pudo guardar cruda.
    expect(precargaDesdeVisita(visita({ url: "adbee.mx" })).url_sitio).toBeUndefined()
    expect(precargaDesdeVisita(visita({ url: "javascript:alert(1)" })).url_sitio).toBeUndefined()
    expect(precargaDesdeVisita(visita({ url: "http://adbee.mx/x" })).url_sitio).toBe("http://adbee.mx/x")
  })

  it("sólo precarga la industria con coincidencia exacta", () => {
    expect(precargaDesdeVisita(visita({ giro: "restaurante" })).industria).toBe("restaurante")
    expect(precargaDesdeVisita(visita({ giro: " Restaurante " })).industria).toBe("restaurante")
  })

  it("un giro de texto libre no se fuerza a una industria", () => {
    // Mandarlo a "otra" arrastraría al diagnóstico un texto que no es industria.
    expect(precargaDesdeVisita(visita({ giro: "agencia de marketing" })).industria).toBeUndefined()
    expect(precargaDesdeVisita(visita({ giro: "otra" })).industria).toBeUndefined()
  })
})
