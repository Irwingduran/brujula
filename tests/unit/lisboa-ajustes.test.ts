// 3.1 — Los ajustes de Lisboa. Dos cosas importan aquí: que nazca APAGADA, y
// que un valor mal escrito en la base no pueda volver absurdo el tope ni
// inventar un firmante.
import { beforeEach, describe, expect, it, vi } from "vitest"

const leer = vi.fn()

vi.mock("@/lib/prisma", () => ({
  prisma: {
    ajuste: {
      findUnique: async ({ where }: { where: { clave: string } }) => leer(where.clave),
      upsert: vi.fn(),
    },
  },
}))

import {
  FIRMANTE_MENSAJES,
  LISBOA_ACTIVA,
  TOPE_SIN_RESPUESTA,
  TRATO_POR_DEFECTO,
  firmante,
  lisboaActiva,
  revisarAjustesDeLisboa,
  topeSinRespuesta,
  tratoPorDefecto,
} from "@/lib/ajustes"

/** Sin fila guardada, como una base recién migrada. */
const sinFila = () => leer.mockResolvedValue(null)
const conValor = (clave: string, valor: string) =>
  leer.mockImplementation(async (c: string) => (c === clave ? { valor } : null))

beforeEach(() => leer.mockReset())

describe("el interruptor nace apagado", () => {
  it("sin fila, Lisboa está apagada", async () => {
    sinFila()
    expect(await lisboaActiva()).toBe(false)
  })

  it("solo el valor 1 la prende; cualquier otra cosa la deja apagada", async () => {
    conValor(LISBOA_ACTIVA, "1")
    expect(await lisboaActiva()).toBe(true)
    for (const valor of ["0", "", "si", "true", "SI"]) {
      conValor(LISBOA_ACTIVA, valor)
      expect(await lisboaActiva(), valor).toBe(false)
    }
  })
})

describe("firmante", () => {
  it("sin definir devuelve el marcador, no un nombre inventado", async () => {
    sinFila()
    expect(await firmante()).toBe("[POR DEFINIR]")
    conValor(FIRMANTE_MENSAJES, "   ")
    expect(await firmante()).toBe("[POR DEFINIR]")
  })

  it("con valor, lo devuelve recortado", async () => {
    conValor(FIRMANTE_MENSAJES, "  Equipo Brújula  ")
    expect(await firmante()).toBe("Equipo Brújula")
  })
})

describe("trato por defecto", () => {
  it("sin definir es «tu»", async () => {
    sinFila()
    expect(await tratoPorDefecto()).toBe("tu")
  })

  it("acepta usted y rechaza cualquier otra cosa", async () => {
    conValor(TRATO_POR_DEFECTO, "usted")
    expect(await tratoPorDefecto()).toBe("usted")
    for (const valor of ["vos", "TU", "ustedes", ""]) {
      conValor(TRATO_POR_DEFECTO, valor)
      expect(await tratoPorDefecto(), valor).toBe("tu")
    }
  })
})

describe("tope de mensajes sin respuesta", () => {
  it("sin definir son 3", async () => {
    sinFila()
    expect(await topeSinRespuesta()).toBe(3)
  })

  it("acepta de 1 a 10", async () => {
    for (const n of ["1", "5", "10"]) {
      conValor(TOPE_SIN_RESPUESTA, n)
      expect(await topeSinRespuesta()).toBe(Number(n))
    }
  })

  it("un valor absurdo vuelve al sugerido, no apaga el freno", async () => {
    // Un 0 dejaría a Lisboa sin tope, que es justo lo que el freno evita.
    for (const valor of ["0", "-1", "11", "999", "tres", "2.5", ""]) {
      conValor(TOPE_SIN_RESPUESTA, valor)
      expect(await topeSinRespuesta(), valor).toBe(3)
    }
  })
})

// El orden importa: `lisboa_activa` habilita borradores dirigidos a clientes
// reales, así que un comando que falla a medias no debe dejarlo prendido.
describe("revisarAjustesDeLisboa", () => {
  it("sin argumentos no hay nada que objetar", () => {
    expect(revisarAjustesDeLisboa({})).toEqual([])
  })

  it("acepta los cuatro válidos", () => {
    expect(
      revisarAjustesDeLisboa({ activa: "1", firmante: "Equipo Brújula", trato: "usted", tope: "5" }),
    ).toEqual([])
  })

  it("el caso que importa: --activa=1 con un --trato inválido falla ENTERO", () => {
    const errores = revisarAjustesDeLisboa({ activa: "1", trato: "vos" })
    expect(errores).toHaveLength(1)
    expect(errores[0]).toContain("--trato")
  })

  it("junta todos los errores, no se detiene en el primero", () => {
    const errores = revisarAjustesDeLisboa({ activa: "si", trato: "vos", tope: "0" })
    expect(errores).toHaveLength(3)
  })

  it("el firmante es texto libre, incluido vaciarlo", () => {
    expect(revisarAjustesDeLisboa({ firmante: "" })).toEqual([])
    expect(revisarAjustesDeLisboa({ firmante: "cualquier cosa --activa=1" })).toEqual([])
  })

  it("rechaza los topes fuera de rango y lo que no es entero", () => {
    for (const tope of ["0", "-1", "11", "2.5", "tres", ""]) {
      expect(revisarAjustesDeLisboa({ tope }), tope).toHaveLength(1)
    }
  })
})
