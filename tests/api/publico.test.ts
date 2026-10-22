import { describe, expect, it } from "vitest"
import { PUERTO_API } from "../support/vitest-servidor"
import { envioValido } from "../support/datos"
import { base } from "../support/base"

const API = `http://127.0.0.1:${PUERTO_API}`

describe("BUG-024: el público no recibe precio mensual ni retorno estimado", () => {
  it("los servicios sugeridos de un lead llegan sin esos dos datos", async () => {
    const creado = await fetch(`${API}/api/leads`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(envioValido(`servicios-${Date.now()}@example.com`)),
    })
    expect(creado.status).toBe(201)
    const { id } = await creado.json()
    const servicios = await (await fetch(`${API}/api/leads/${id}/services`)).json()
    expect(servicios.length).toBeGreaterThan(0)
    for (const { service } of servicios) {
      expect(service.price_monthly).toBeNull()
      expect(service.roi_estimate).toBeNull()
      expect(service.name).toBeTruthy()
    }
  })
})

describe("SEC-010: POST /api/diagnostico es sólo para el admin", () => {
  it("rechaza la llamada sin sesión antes de correr el pipeline", async () => {
    const r = await fetch(`${API}/api/diagnostico`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ formData: {} }),
    })
    expect(r.status).toBe(401)
  })
})

describe("Servicios inactivos", () => {
  it("un servicio desactivado no llega a la página pública", async () => {
    const creado = await fetch(`${API}/api/leads`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(envioValido(`inactivo-${Date.now()}@example.com`)),
    })
    const { id } = await creado.json()
    const antes = await (await fetch(`${API}/api/leads/${id}/services`)).json()
    expect(antes.length).toBeGreaterThan(0)
    const desactivado = antes[0].service.id
    await base.service.update({ where: { id: desactivado }, data: { active: false } })
    try {
      const despues = await (await fetch(`${API}/api/leads/${id}/services`)).json()
      expect(despues.map((s: { service: { id: string } }) => s.service.id)).not.toContain(desactivado)
      expect(despues.length).toBe(antes.length - 1)
    } finally {
      await base.service.update({ where: { id: desactivado }, data: { active: true } })
    }
  })
})
