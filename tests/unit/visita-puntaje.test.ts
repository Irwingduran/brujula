import { describe, expect, it } from "vitest"
import { construirVisitaExterna, depurarDependencias, estadoComponentes, indiceMensaje, sintomasDesdeCriterios, veredictoVisita, VISITA_PUNTOS } from "@/lib/visitas/puntaje"
import { VISITA_ITEMS } from "@/lib/visitas/items"
import { VisitaExternaInputSchema } from "@/lib/diagnostico/schemas"

// Filas reales del CSV de Monterrey (brujula-expo/brujula-visitas-2026-09-10.csv),
// con lo que visita.html calculó. El port se verificó contra las 28; aquí
// quedan tres, una por veredicto, para que no se desvíe.
const CASOS: { negocio: string; veredicto: string; enc: number; web: number; red_pct: number; mensaje: string; criterios: Record<string, number>; sintomas: string[] }[] = [
  { negocio: "JV Ingeniería", veredicto: "bien", enc: 63, web: 80, red_pct: 83, mensaje: "No probado",
    criterios: { g_nombre: 1, g_vende: 0, m_resenas: 1, m_recientes: 1, m_rating: 0, w_tiene: 1, w_movil: 1, w_claro: 1, w_contacto: 1, w_vigente: 0, w_compra: 0, w_mide: 1, r_tiene: 1, r_reciente: 1, r_bio: 1, r_contenido: 0, a_anuncios: 0, wa_business: 3, c_datos: 0, c_stand: 1 },
    sintomas: ["sin_google_business", "presencia_desactualizada", "comunicacion_fragmentada"] },
  { negocio: "Smarter Soluciones", veredicto: "dificil", enc: 30, web: 80, red_pct: 83, mensaje: "No probado",
    criterios: { g_nombre: 1, g_vende: 0, m_ficha: 0, m_resenas: 0, m_rating: 0, w_tiene: 1, w_movil: 1, w_claro: 1, w_contacto: 1, w_vigente: 1, w_compra: 0, w_mide: 0, r_tiene: 1, r_reciente: 1, r_bio: 0, r_contenido: 1, a_anuncios: 0, wa_business: 3, c_datos: 1, c_stand: 1 },
    sintomas: ["sin_google_business", "sin_resenas", "sin_metricas"] },
  { negocio: "Vox Promocionales e Imprenta", veredicto: "pero", enc: 82, web: 80, red_pct: 50, mensaje: "No probado",
    criterios: { g_nombre: 1, g_vende: 0, m_ficha: 2, m_resenas: 2, m_recientes: 1, m_rating: 0, w_tiene: 1, w_movil: 1, w_claro: 1, w_contacto: 1, w_vigente: 0, w_compra: 0, w_mide: 1, r_tiene: 1, r_reciente: 0, r_bio: 1, r_contenido: 0, a_anuncios: 0, wa_business: 3, c_datos: 1, c_stand: 1 },
    sintomas: ["sin_google_business", "presencia_desactualizada"] },
]

describe("port de visita.html", () => {
  it("la tabla de puntos cubre cada opción de cada criterio", () => {
    for (const item of VISITA_ITEMS) expect(VISITA_PUNTOS[item.id], item.id).toHaveLength(item.opciones.length)
  })
  it.each(CASOS)("$negocio: veredicto, porcentajes y síntomas iguales a la tarjeta", (c) => {
    const msg = indiceMensaje(c.mensaje)
    const v = veredictoVisita(c.criterios, msg)
    expect(v.key).toBe(c.veredicto)
    expect([Math.round(v.pct.enc * 100), Math.round(v.pct.web * 100), Math.round(v.pct.red * 100)]).toEqual([c.enc, c.web, c.red_pct])
    expect(sintomasDesdeCriterios(c.criterios, msg)).toEqual(c.sintomas)
  })
  it("sin sitio el eje web vale 0; sin respuesta al mensaje «bien» baja a «pero»", () => {
    const base = CASOS[0].criterios
    expect(veredictoVisita({ ...base, w_tiene: 0 }, 4).pct.web).toBe(0)
    expect(veredictoVisita(base, 4).key).toBe("bien")
    expect(veredictoVisita(base, 0).key).toBe("pero")
  })
  it("construye una VisitaExternaInput válida sin c_stand y con hallazgos malos primero", () => {
    const visita = construirVisitaExterna({
      codigo: "clx0agente1", fecha: "2026-11-16T18:00:00.000Z", negocio: "Vox Promocionales", ciudad: "Monterrey", vende: "promocionales",
      competidor: "Promo Norte", mensaje: "No probado", criterios: CASOS[2].criterios, evidencia: "Instagram sin publicar desde julio.",
    })
    expect(VisitaExternaInputSchema.safeParse(visita).success).toBe(true)
    expect(visita).toMatchObject({ campana: "agente_v0", codigo_corto: "ENTE1", veredicto: "pero", enc: 82, web: 80, red_pct: 50, stand: null })
    expect(visita.criterios).not.toHaveProperty("c_stand")
    expect(visita.hallazgos[0]).toContain("Promo Norte")
    expect(visita.hallazgos.length).toBeLessThanOrEqual(6)
  })
})

// Reglas alineadas con el catálogo interno para el agente validador (v3 del
// contrato en docs/COMPONENTES_VALIDADOR.json).
describe("contrato con el validador", () => {
  const estado = (a: Record<string, number>, id: string) =>
    estadoComponentes(a, indiceMensaje("No probado")).find((c) => c.componente === id)

  it("sin_presencia_digital es sin sitio y sin ficha, no sin redes", () => {
    // Sin sitio y sin ficha: falla, aunque tenga redes.
    expect(sintomasDesdeCriterios({ w_tiene: 0, m_ficha: 0, r_tiene: 1 }, 4)).toContain("sin_presencia_digital")
    // Sin sitio y sin redes pero con ficha: ya no es ausencia de presencia.
    expect(sintomasDesdeCriterios({ w_tiene: 0, m_ficha: 2, r_tiene: 0 }, 4)).not.toContain("sin_presencia_digital")
  })

  it("el caso de redes vive en sin_redes_sociales", () => {
    expect(sintomasDesdeCriterios({ r_tiene: 0 }, 4)).toContain("sin_redes_sociales")
    expect(sintomasDesdeCriterios({ r_tiene: 1 }, 4)).not.toContain("sin_redes_sociales")
  })

  it("g_nombre alimenta sin_google_business", () => {
    expect(sintomasDesdeCriterios({ g_nombre: 0 }, 4)).toContain("sin_google_business")
  })

  it("descarta la vigencia de un sitio que no existe y la actividad de redes que no existen", () => {
    const depurado = depurarDependencias({ w_tiene: 0, w_vigente: 0, r_tiene: 0, r_reciente: 0 })
    expect(depurado).not.toHaveProperty("w_vigente")
    expect(depurado).not.toHaveProperty("r_reciente")
    // Sin ese guarda salían juntos: no hay presencia que esté desactualizada.
    const ids = sintomasDesdeCriterios({ w_tiene: 0, m_ficha: 0, w_vigente: 0, r_tiene: 0, r_reciente: 0 }, 4)
    expect(ids).toContain("sin_presencia_digital")
    expect(ids).not.toContain("presencia_desactualizada")
  })

  it("informa falla, sano o no_observado por componente, sin truncar a 5", () => {
    const criterios = CASOS[0].criterios
    const cuadro = estadoComponentes(criterios, indiceMensaje(CASOS[0].mensaje))
    expect(cuadro.length).toBeGreaterThan(5)
    expect(estado(criterios, "sin_resenas")).toMatchObject({ estado: "sano", tono: "mid" })
    expect(estado(criterios, "presencia_desactualizada")).toMatchObject({ estado: "falla", tono: "bad" })
    // Tiene sitio, así que la regla no se dispara: se miró y está bien.
    expect(estado(criterios, "sin_presencia_digital")).toMatchObject({ estado: "sano", tono: "good" })
    // Y sin ningún criterio marcado, el componente no se observó.
    expect(estado({}, "sin_presencia_digital")).toMatchObject({ estado: "no_observado", tono: null })
  })

  it("un componente descartado por dependencia queda en no_observado y lo dice", () => {
    const c = estado({ w_tiene: 0, m_ficha: 0, w_vigente: 0, r_tiene: 0 }, "presencia_desactualizada")
    expect(c).toMatchObject({ estado: "no_observado", criterios_descartados: ["w_vigente"] })
  })

  it("el peor tono gana cuando varios criterios sostienen el componente", () => {
    expect(estado({ m_ficha: 2, g_vende: 0, g_nombre: 1 }, "sin_google_business")).toMatchObject({
      estado: "falla",
      tono: "bad",
    })
  })
})
