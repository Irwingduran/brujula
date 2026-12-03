// B3 — La retención sale de variables de entorno, y una variable mal escrita
// no debe poder borrar la bitácora de golpe: de ahí los mínimos.
import { describe, expect, it, vi } from "vitest"
import {
  corteDeRetencion,
  diasDeRetencion,
  RETENCION_MINIMA,
  RETENCION_SUGERIDA,
} from "@/lib/agentes/core/retencion"

const AUDITORIA = "AGENTES_AUDITORIA_RETENCION_DIAS"
const IDEMPOTENCIA = "AGENTES_IDEMPOTENCIA_RETENCION_DIAS"

describe("diasDeRetencion", () => {
  it("sin variable usa lo sugerido: 90 y 7 días", () => {
    expect(diasDeRetencion(AUDITORIA, {})).toBe(RETENCION_SUGERIDA.auditoriaDias)
    expect(diasDeRetencion(IDEMPOTENCIA, {})).toBe(RETENCION_SUGERIDA.idempotenciaDias)
    expect(diasDeRetencion(AUDITORIA, { [AUDITORIA]: "" })).toBe(90)
  })

  it("respeta un valor válido", () => {
    expect(diasDeRetencion(AUDITORIA, { [AUDITORIA]: "365" })).toBe(365)
    expect(diasDeRetencion(IDEMPOTENCIA, { [IDEMPOTENCIA]: "30" })).toBe(30)
  })

  it("por debajo del mínimo usa lo sugerido y avisa", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    // 1 día de bitácora sería perder la constancia casi entera.
    expect(diasDeRetencion(AUDITORIA, { [AUDITORIA]: "1" })).toBe(90)
    expect(diasDeRetencion(IDEMPOTENCIA, { [IDEMPOTENCIA]: "0" })).toBe(7)
    expect(warn).toHaveBeenCalledTimes(2)
    warn.mockRestore()
  })

  it("un valor que no es entero usa lo sugerido y no se imprime", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    expect(diasDeRetencion(AUDITORIA, { [AUDITORIA]: "noventa" })).toBe(90)
    expect(diasDeRetencion(AUDITORIA, { [AUDITORIA]: "90.5" })).toBe(90)
    expect(String(warn.mock.calls[0][0])).not.toContain("noventa")
    warn.mockRestore()
  })

  it("los mínimos son 30 y 1", () => {
    expect(RETENCION_MINIMA).toEqual({ auditoriaDias: 30, idempotenciaDias: 1 })
    expect(diasDeRetencion(AUDITORIA, { [AUDITORIA]: "30" })).toBe(30)
    expect(diasDeRetencion(IDEMPOTENCIA, { [IDEMPOTENCIA]: "1" })).toBe(1)
  })
})

describe("corteDeRetencion", () => {
  it("es la fecha de hace N días", () => {
    const ahora = new Date("2026-12-02T12:00:00.000Z")
    expect(corteDeRetencion(7, ahora).toISOString()).toBe("2026-11-25T12:00:00.000Z")
    expect(corteDeRetencion(90, ahora).toISOString()).toBe("2026-09-03T12:00:00.000Z")
  })
})
