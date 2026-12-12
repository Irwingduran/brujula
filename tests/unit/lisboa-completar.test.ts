// 3.4 — Las dos piezas de lógica pura de completar una tarea: cuándo vence la
// siguiente y si se crea o solo se propone.
import { describe, expect, it, vi } from "vitest"
import type { Prisma } from "@prisma/client"
import { decidirSiguienteTarea, guardarSenales, vencimiento } from "@/lib/agentes/lisboa/completar"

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

// A1 — La guarda contra señales repetidas compara el detalle, no solo el tipo:
// dos señales del mismo tipo con detalles distintos son dos avisos distintos.
describe("guardarSenales", () => {
  const contexto = { contactoId: "c1", tareaId: "t1" }

  /**
   * Un `tx` que solo sabe de las señales sin atender que se le declaran.
   *
   * Filtra como filtraría la base: un campo que la consulta no manda no
   * restringe nada. Esa distinción es la que hace que estas pruebas fallen con
   * la guarda vieja —que no mandaba `detalle`— en vez de pasar por accidente.
   */
  const txFalso = (existentes: { tipo: string; detalle: string }[] = []) => {
    const findFirst = vi.fn(async ({ where }: { where: { tipo: string; detalle?: string } }) => {
      const hay = existentes.some(
        (e) => e.tipo === where.tipo && (where.detalle === undefined || e.detalle === where.detalle),
      )
      return hay ? { id: "ya-esta" } : null
    })
    const create = vi.fn(async (_args: { data: { tipo: string; detalle: string } }) => ({ id: "nueva" }))
    const tx = { senalAgente: { findFirst, create } } as unknown as Prisma.TransactionClient
    return { tx, findFirst, create }
  }

  it("(a) mismo tipo y mismo detalle ya existente: no crea", async () => {
    const { tx, findFirst, create } = txFalso([{ tipo: "en_riesgo", detalle: "no contesta desde el martes" }])

    const guardadas = await guardarSenales(
      tx,
      [{ tipo: "en_riesgo", detalle: "no contesta desde el martes" }],
      contexto,
    )

    expect(guardadas).toBe(0)
    expect(create).not.toHaveBeenCalled()
    // El detalle viaja en la consulta: es lo que hace la guarda más fina.
    expect(findFirst.mock.calls[0]?.[0].where).toMatchObject({
      tipo: "en_riesgo",
      detalle: "no contesta desde el martes",
      contacto_id: "c1",
      tarea_id: "t1",
    })
  })

  it("(b) mismo tipo con detalle distinto: la guarda", async () => {
    const { tx, create } = txFalso([{ tipo: "en_riesgo", detalle: "no contesta desde el martes" }])

    const guardadas = await guardarSenales(
      tx,
      [{ tipo: "en_riesgo", detalle: "pidió hablar con una persona" }],
      contexto,
    )

    expect(guardadas).toBe(1)
    expect(create).toHaveBeenCalledTimes(1)
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      data: { tipo: "en_riesgo", detalle: "pidió hablar con una persona" },
    })
  })

  it("(c) dos señales iguales en la misma llamada: crea una", async () => {
    const { tx, create } = txFalso()

    const guardadas = await guardarSenales(
      tx,
      [
        { tipo: "dato_faltante", detalle: "falta el RFC" },
        { tipo: "dato_faltante", detalle: "falta el RFC" },
      ],
      contexto,
    )

    expect(guardadas).toBe(1)
    expect(create).toHaveBeenCalledTimes(1)
  })
})
