import { afterEach, describe, expect, it } from "vitest"
import {
  generarToken,
  hashToken,
  igualesEnTiempoConstante,
  prefijoDeToken,
  tokenDelHeader,
} from "@/lib/agentes/core/tokens"
import { esDeLectura, revisarPermisos } from "@/lib/agentes/core/permisos"
import { hashDeEntrada } from "@/lib/agentes/core/idempotencia"
import { segundosDeEspera } from "@/lib/agentes/core/rate-limit"

const pimientaOriginal = process.env.AGENTES_TOKEN_PEPPER
afterEach(() => {
  if (pimientaOriginal === undefined) delete process.env.AGENTES_TOKEN_PEPPER
  else process.env.AGENTES_TOKEN_PEPPER = pimientaOriginal
})

describe("tokens de agente", () => {
  it("nacen marcados, irrepetibles y con 256 bits de azar", () => {
    const a = generarToken("lisboa")
    const b = generarToken("lisboa")
    expect(a).toMatch(/^brj_lisboa_[A-Za-z0-9_-]{43}$/)
    expect(a).not.toBe(b)
    // El prefijo sale del azar, no de la marca: dos tokens del mismo agente
    // no pueden compartirlo, porque si no no sirve para reconocerlos.
    expect(prefijoDeToken(a)).toBe(a.slice("brj_lisboa_".length, "brj_lisboa_".length + 8))
    expect(prefijoDeToken(a)).not.toBe(prefijoDeToken(b))
  })

  it("el hash no deja recuperar el token y cambia con la pimienta", () => {
    const token = generarToken("kioto")
    delete process.env.AGENTES_TOKEN_PEPPER
    const sinPimienta = hashToken(token)
    expect(sinPimienta).toMatch(/^[0-9a-f]{64}$/)
    expect(sinPimienta).not.toContain(token.slice(10))
    expect(hashToken(token)).toBe(sinPimienta)

    process.env.AGENTES_TOKEN_PEPPER = "pimienta-de-pruebas"
    const conPimienta = hashToken(token)
    expect(conPimienta).not.toBe(sinPimienta)
    expect(hashToken(token)).toBe(conPimienta)
  })

  it("compara sin fugarse por el largo y lee el header Bearer", () => {
    expect(igualesEnTiempoConstante("abc", "abc")).toBe(true)
    expect(igualesEnTiempoConstante("abc", "abd")).toBe(false)
    expect(igualesEnTiempoConstante("abc", "abcd")).toBe(false)
    expect(igualesEnTiempoConstante("", "")).toBe(true)

    const con = (authorization?: string) =>
      tokenDelHeader(new Request("http://x", { headers: authorization ? { authorization } : {} }))
    expect(con("Bearer secreto")).toBe("secreto")
    expect(con("Bearer   secreto  ")).toBe("secreto")
    expect(con("secreto")).toBe("")
    expect(con("Basic secreto")).toBe("")
    expect(con()).toBe("")
  })
})

describe("catálogo de permisos", () => {
  it("cada agente solo puede recibir sus propios scopes", () => {
    expect(revisarPermisos("lisboa", ["fichas:read", "borradores:write"])).toEqual({
      validos: ["fichas:read", "borradores:write"],
      rechazados: [],
    })
    // Los de Kioto no son de Lisboa, y un scope inventado tampoco.
    expect(revisarPermisos("lisboa", ["visitas:write", "todo:write"])).toEqual({
      validos: [],
      rechazados: ["visitas:write", "todo:write"],
    })
  })

  it("distingue lectura de escritura por el sufijo", () => {
    expect(esDeLectura("pendientes:read")).toBe(true)
    expect(esDeLectura("borradores:write")).toBe(false)
  })
})

describe("huella del cuerpo para la idempotencia", () => {
  it("no depende del orden de las llaves, pero sí del contenido", () => {
    expect(hashDeEntrada({ a: 1, b: { c: 2, d: 3 } })).toBe(hashDeEntrada({ b: { d: 3, c: 2 }, a: 1 }))
    expect(hashDeEntrada({ a: 1 })).not.toBe(hashDeEntrada({ a: 2 }))
    // El orden de un arreglo sí importa: no es lo mismo decir las cosas al revés.
    expect(hashDeEntrada([1, 2])).not.toBe(hashDeEntrada([2, 1]))
    expect(hashDeEntrada({ a: 1, b: undefined })).toBe(hashDeEntrada({ a: 1 }))
  })
})

describe("espera del límite de uso", () => {
  it("nunca pide esperar menos de un segundo", () => {
    expect(segundosDeEspera({ success: false, limit: 20, remaining: 0, reset: 0, degradado: false })).toBe(1)
    const enDiezSegundos = Date.now() + 10_000
    const espera = segundosDeEspera({ success: false, limit: 20, remaining: 0, reset: enDiezSegundos, degradado: false })
    expect(espera).toBeGreaterThanOrEqual(9)
    expect(espera).toBeLessThanOrEqual(10)
  })
})
