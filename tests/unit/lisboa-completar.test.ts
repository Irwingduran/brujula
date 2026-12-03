// 3.4 — Las dos piezas de lógica pura de completar una tarea: cuándo vence la
// siguiente y si se crea o solo se propone.
import { describe, expect, it, vi } from "vitest"
import { decidirSiguienteTarea, vencimiento } from "@/lib/agentes/lisboa/completar"

describe("vencimiento", () => {
  const ahora = new Date("2026-12-01T20:00:00.000Z") // 14:00 en CDMX

  /** La hora local que se vería en esa zona. */
  const horaEn = (fecha: Date, zona: string) =>
    new Intl.DateTimeFormat("en-US", { timeZone: zona, hour: "2-digit", hour12: false }).format(fecha)

  it("cae a las 10:00 en la zona del contacto, no a las 10 UTC", () => {
    const enMexico = vencimiento(2, "America/Mexico_City", ahora)
    expect(horaEn(enMexico, "America/Mexico_City")).toBe("10")
  })

  it("y respeta zonas distintas: Tijuana y Cancún no son la misma hora", () => {
    for (const zona of ["America/Tijuana", "America/Cancun", "America/Hermosillo"]) {
      const cuando = vencimiento(3, zona, ahora)
      expect(horaEn(cuando, zona), zona).toBe("10")
    }
    // Y el instante es distinto en cada una, porque 10:00 local no coincide.
    const tijuana = vencimiento(3, "America/Tijuana", ahora).getTime()
    const cancun = vencimiento(3, "America/Cancun", ahora).getTime()
    expect(tijuana).not.toBe(cancun)
  })

  it("sin zona guardada usa la Ciudad de México", () => {
    const cuando = vencimiento(1, null, ahora)
    expect(horaEn(cuando, "America/Mexico_City")).toBe("10")
  })

  it("cae en el día que toca", () => {
    const dia = (f: Date) =>
      new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Mexico_City" }).format(f)
    expect(dia(vencimiento(1, null, ahora))).toBe("2026-12-02")
    expect(dia(vencimiento(7, null, ahora))).toBe("2026-12-08")
  })

  it("una zona inventada no tumba la escritura", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const cuando = vencimiento(2, "Marte/Olympus", ahora)
    expect(cuando.getTime()).toBeGreaterThan(ahora.getTime())
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})

describe("decidirSiguienteTarea", () => {
  it("solo sin_accion la crea de inmediato", () => {
    expect(decidirSiguienteTarea("sin_accion")).toBe("crear")
  })

  it("borrador_listo solo la propone: el mensaje todavía no salió", () => {
    // Si se creara ya, una tarea «sin respuesta» aparecería en /pendientes
    // antes de que el cliente reciba nada, y Lisboa perseguiría una respuesta
    // a un mensaje que nadie vio.
    expect(decidirSiguienteTarea("borrador_listo")).toBe("proponer")
  })

  it("los resultados que detienen la secuencia tampoco la crean", () => {
    for (const resultado of ["requiere_humano", "cliente_respondio", "descartar"]) {
      expect(decidirSiguienteTarea(resultado), resultado).toBe("proponer")
    }
  })
})
