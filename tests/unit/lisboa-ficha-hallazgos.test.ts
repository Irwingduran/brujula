// A2 — Los hallazgos de la ficha de Lisboa se deduplican ANTES de cortar a
// tres. Antes se cortaba primero, así que tres componentes con la misma acción
// sugerida llenaban el cupo con el mismo texto y los hallazgos distintos nunca
// llegaban a Lisboa.
//
// Son funciones puras: no hay base ni Prisma de por medio.
import { describe, expect, it } from "vitest"
import { hallazgosDeDiagnostico, hallazgosDeValidacion } from "@/lib/agentes/lisboa/ficha"

/** El resultado del validador, visto como lo ve la ficha. */
const validacion = (...acciones: unknown[]) => ({
  componentes: acciones.map((accionSugerida) => ({ accionSugerida })),
})

/** El diagnóstico v2 del lead, con la misma forma mínima. */
const diagnostico = (...resumenes: unknown[]) => ({
  findings: resumenes.map((summary) => ({ summary })),
})

describe("hallazgosDeValidacion", () => {
  it("deduplica antes de cortar: [X, X, Y, Z] da [X, Y, Z]", () => {
    expect(hallazgosDeValidacion(validacion("X", "X", "Y", "Z"))).toEqual(["X", "Y", "Z"])
  })

  it("tres distintos entran los tres, en orden", () => {
    expect(hallazgosDeValidacion(validacion("A", "B", "C"))).toEqual(["A", "B", "C"])
  })

  it("cuatro distintos deja los tres primeros", () => {
    expect(hallazgosDeValidacion(validacion("A", "B", "C", "D"))).toEqual(["A", "B", "C"])
  })

  it("lo que no es arreglo va vacío", () => {
    expect(hallazgosDeValidacion(undefined)).toEqual([])
    expect(hallazgosDeValidacion(null)).toEqual([])
    expect(hallazgosDeValidacion({})).toEqual([])
    expect(hallazgosDeValidacion({ componentes: "X" })).toEqual([])
    expect(hallazgosDeValidacion("X")).toEqual([])
  })

  it("descarta vacíos, espacios y lo que no es texto", () => {
    expect(hallazgosDeValidacion(validacion("", "   ", null, undefined, 7, {}, "A"))).toEqual(["A"])
  })

  it("compara el texto ya recortado, así que los espacios no hacen otro hallazgo", () => {
    expect(hallazgosDeValidacion(validacion("  X  ", "X", " Y"))).toEqual(["X", "Y"])
  })

  it("conserva «Mapa» y «mapa» como hallazgos distintos", () => {
    expect(hallazgosDeValidacion(validacion("Mapa", "mapa", "Web"))).toEqual(["Mapa", "mapa", "Web"])
  })

  it("con duplicados de sobra todavía llena los tres cupos", () => {
    expect(hallazgosDeValidacion(validacion("X", "X", "Y", "Y", "Z", "W"))).toEqual(["X", "Y", "Z"])
  })
})

describe("hallazgosDeDiagnostico", () => {
  it("deduplica antes de cortar: [X, X, Y, Z] da [X, Y, Z]", () => {
    expect(hallazgosDeDiagnostico(diagnostico("X", "X", "Y", "Z"))).toEqual(["X", "Y", "Z"])
  })

  it("tres distintos entran los tres, en orden", () => {
    expect(hallazgosDeDiagnostico(diagnostico("A", "B", "C"))).toEqual(["A", "B", "C"])
  })

  it("cuatro distintos deja los tres primeros", () => {
    expect(hallazgosDeDiagnostico(diagnostico("A", "B", "C", "D"))).toEqual(["A", "B", "C"])
  })

  it("lo que no es arreglo va vacío", () => {
    expect(hallazgosDeDiagnostico(undefined)).toEqual([])
    expect(hallazgosDeDiagnostico(null)).toEqual([])
    expect(hallazgosDeDiagnostico({})).toEqual([])
    expect(hallazgosDeDiagnostico({ findings: "X" })).toEqual([])
    expect(hallazgosDeDiagnostico("X")).toEqual([])
  })

  it("descarta vacíos, espacios y lo que no es texto", () => {
    expect(hallazgosDeDiagnostico(diagnostico("", "   ", null, undefined, 7, {}, "A"))).toEqual([
      "A",
    ])
  })

  it("compara el texto ya recortado, así que los espacios no hacen otro hallazgo", () => {
    expect(hallazgosDeDiagnostico(diagnostico("  X  ", "X", " Y"))).toEqual(["X", "Y"])
  })

  it("conserva «Mapa» y «mapa» como hallazgos distintos", () => {
    expect(hallazgosDeDiagnostico(diagnostico("Mapa", "mapa", "Web"))).toEqual(["Mapa", "mapa", "Web"])
  })

  it("con duplicados de sobra todavía llena los tres cupos", () => {
    expect(hallazgosDeDiagnostico(diagnostico("X", "X", "Y", "Y", "Z", "W"))).toEqual([
      "X",
      "Y",
      "Z",
    ])
  })
})
