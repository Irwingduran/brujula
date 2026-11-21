import { describe, expect, it } from "vitest"
import {
  VERSION_CATALOGO,
  procedenciaDeSintoma,
  productorPresenciaExterior,
  productorVisitaAgente,
  sintomasInternos,
} from "@/lib/validador/contrato"

describe("payload para el validador", () => {
  it("el contrato va en la v4", () => {
    expect(VERSION_CATALOGO).toBe(4)
  })

  it("un síntoma que cita la visita viaja como eco, no como observación propia", () => {
    expect(procedenciaDeSintoma(["branch.ventas", "visita.m_ficha"])).toEqual({
      procedencia: "cito_visita",
      citaVisita: ["visita.m_ficha"],
    })
    expect(procedenciaDeSintoma(["branch.ventas"])).toEqual({
      procedencia: "solo_interno",
      citaVisita: [],
    })
  })

  it("traduce los síntomas guardados y descarta lo que no cuadra con el esquema", () => {
    const sintomas = sintomasInternos([
      {
        sintomaId: "sin_google_business",
        score: 4,
        evidencia: "No aparece al buscar su nombre",
        evidenceIds: ["visita.g_nombre"],
        confidence: "alta",
      },
    ])
    expect(sintomas).toEqual([
      {
        componente: "sin_google_business",
        severidad: 4,
        confianza: "alta",
        procedencia: "cito_visita",
        citaVisita: ["visita.g_nombre"],
        evidencia: "No aparece al buscar su nombre",
      },
    ])
    expect(sintomasInternos(null)).toEqual([])
    expect(sintomasInternos([{ sintomaId: "x" }])).toEqual([])
  })

  it("el productor de la visita manda estado, tono y la url de la evidencia", () => {
    const p = productorVisitaAgente(
      { w_tiene: 0, m_ficha: 2, r_tiene: 0, g_nombre: 0 },
      "No probado",
      { g_nombre: { url: "https://google.com/search?q=x", captura: null, nota: "" } } as never,
      "2026-11-21T10:00:00.000Z",
    )
    expect(p.id).toBe("visita_agente")
    const porId = new Map(p.componentes.map((c) => [c.componente, c]))

    // La regla exige sitio Y ficha: con ficha completa no falla, aunque
    // w_tiene venga en bad. El estado lo decide la regla, el tono informa.
    expect(porId.get("sin_presencia_digital")).toMatchObject({ estado: "sano", tono: "bad" })
    expect(porId.get("sin_redes_sociales")).toMatchObject({ estado: "falla", tono: "bad" })
    expect(porId.get("sin_google_business")?.estado).toBe("falla")
    expect(porId.get("sin_google_business")?.criterios).toEqual(
      expect.arrayContaining([{ id: "g_nombre", opcion: 0, tono: "bad", url: "https://google.com/search?q=x" }]),
    )
  })

  it("el productor de presencia exterior es opcional y no viaja vacío", () => {
    expect(productorPresenciaExterior(null, null, null, null)).toBeNull()
  })
})
