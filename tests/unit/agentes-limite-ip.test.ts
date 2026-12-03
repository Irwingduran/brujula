// B1 — El cupo por IP y el tope de la bitácora, probados sin Redis (que es
// como corren las pruebas y el desarrollo). Sin Redis las rutas quedan
// ABIERTAS a propósito, pero el respaldo en memoria sigue frenando una
// inundación dentro de la instancia.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { reiniciarMemoria } from "@/lib/auth/login-limite"
import {
  cupoPorIp,
  puedeRegistrarRechazo,
  registrarRechazoPorIp,
  revisarLimitePorIp,
  segundosDeEspera,
  TOPE_RECHAZOS,
} from "@/lib/agentes/core/rate-limit"

const original = { ...process.env }
beforeEach(() => reiniciarMemoria())
afterEach(() => {
  delete process.env.AGENTES_LIMITE_IP_POR_MINUTO
  if (original.AGENTES_LIMITE_IP_POR_MINUTO) {
    process.env.AGENTES_LIMITE_IP_POR_MINUTO = original.AGENTES_LIMITE_IP_POR_MINUTO
  }
  vi.restoreAllMocks()
})

describe("cupoPorIp", () => {
  it("por defecto es 120, el valor sugerido", () => {
    expect(cupoPorIp()).toBe(120)
  })

  it("se puede configurar, y 0 lo apaga", () => {
    process.env.AGENTES_LIMITE_IP_POR_MINUTO = "300"
    expect(cupoPorIp()).toBe(300)
    process.env.AGENTES_LIMITE_IP_POR_MINUTO = "0"
    expect(cupoPorIp()).toBe(0)
  })

  it("un valor inválido usa el sugerido y avisa sin imprimirlo", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    process.env.AGENTES_LIMITE_IP_POR_MINUTO = "doscientos"
    expect(cupoPorIp()).toBe(120)
    expect(warn).toHaveBeenCalledTimes(1)
    expect(String(warn.mock.calls[0][0])).not.toContain("doscientos")

    process.env.AGENTES_LIMITE_IP_POR_MINUTO = "-5"
    expect(cupoPorIp()).toBe(120)
  })
})

describe("revisarLimitePorIp sin Redis", () => {
  it("LEER no consume: mirar mil veces no agota el cupo", async () => {
    // Esto es lo que cambió en M-1. Antes cada lectura contaba, así que un
    // agente legítimo trabajando rápido se chocaba con un 429 que no le toca.
    process.env.AGENTES_LIMITE_IP_POR_MINUTO = "3"
    const ip = "203.0.113.7"
    for (let i = 0; i < 1000; i++) {
      expect((await revisarLimitePorIp(ip)).success, `lectura ${i + 1}`).toBe(true)
    }
  })

  it("lo que consume son los rechazos, y al agotarse niega", async () => {
    process.env.AGENTES_LIMITE_IP_POR_MINUTO = "3"
    const ip = "203.0.113.7"
    for (let i = 0; i < 3; i++) {
      expect((await revisarLimitePorIp(ip)).success, `antes del rechazo ${i + 1}`).toBe(true)
      await registrarRechazoPorIp(ip)
    }
    const cuarto = await revisarLimitePorIp(ip)
    expect(cuarto.success).toBe(false)
    expect(cuarto.degradado).toBe(true)
    expect(segundosDeEspera(cuarto)).toBeGreaterThan(0)
  })

  it("cada IP cuenta por separado", async () => {
    process.env.AGENTES_LIMITE_IP_POR_MINUTO = "1"
    await registrarRechazoPorIp("203.0.113.7")
    expect((await revisarLimitePorIp("203.0.113.7")).success).toBe(false)
    expect((await revisarLimitePorIp("198.51.100.1")).success).toBe(true)
  })

  it("con el cupo en 0 nunca niega, ni contando rechazos", async () => {
    process.env.AGENTES_LIMITE_IP_POR_MINUTO = "0"
    for (let i = 0; i < 50; i++) {
      await registrarRechazoPorIp("203.0.113.7")
      expect((await revisarLimitePorIp("203.0.113.7")).success).toBe(true)
    }
  })
})

describe("puedeRegistrarRechazo", () => {
  it("5 filas, luego una masiva, luego nada", async () => {
    const ip = "203.0.113.7"
    for (let i = 1; i <= TOPE_RECHAZOS; i++) {
      expect(await puedeRegistrarRechazo(ip)).toEqual({ registrar: true, masivo: false, intentos: i })
    }
    expect(await puedeRegistrarRechazo(ip)).toEqual({
      registrar: true,
      masivo: true,
      intentos: TOPE_RECHAZOS + 1,
    })
    for (let i = 0; i < 20; i++) {
      expect((await puedeRegistrarRechazo(ip)).registrar).toBe(false)
    }
  })

  it("cada IP tiene su propio tope", async () => {
    for (let i = 0; i <= TOPE_RECHAZOS + 5; i++) await puedeRegistrarRechazo("203.0.113.7")
    expect((await puedeRegistrarRechazo("198.51.100.1")).registrar).toBe(true)
  })
})
