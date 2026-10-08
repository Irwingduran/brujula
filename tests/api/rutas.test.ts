import { afterAll, describe, expect, it } from "vitest"
import { PRIVACIDAD_VERSION, versionPrivacidadConocida } from "@/lib/privacidad"
import { base } from "../support/base"
import { PUERTO_API } from "../support/vitest-servidor"

const API = `http://127.0.0.1:${PUERTO_API}`

function envioValido(email: string, step2Extra: Record<string, unknown> = {}) {
  return {
    wizardData: {
      step1: {
        nombre: "QA API",
        industria: "servicios_profesionales",
        tamano_empresa: "2_5",
        dolores_principales: ["falta_seguimiento"],
        herramientas_actuales: ["whatsapp"],
      },
      step2: { respuestas_branch: {}, respuestas_normalizadas: [], email, ...step2Extra },
      step3: { respuestas_ia: [], respuestas_normalizadas: [], presupuesto: "no_definido", urgencia: "solo_explorando" },
    },
  }
}

const postJson = (ruta: string, body: unknown) =>
  fetch(`${API}${ruta}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })

afterAll(() => base.$disconnect())

describe("admin y leads", () => {
  it("GET /api/leads sin sesión responde 401", async () => {
    expect((await fetch(`${API}/api/leads`)).status).toBe(401)
  })

  it("POST /api/leads con datos inválidos responde 400", async () => {
    expect((await postJson("/api/leads", { wizardData: { step1: {}, step2: {} } })).status).toBe(400)
  })
})

describe("FORM-010: la constancia nunca impide crear el lead", () => {
  it("una versión desconocida y una casilla mal formada se guardan como vacías", async () => {
    const email = `api-${Date.now()}@example.com`
    const r = await postJson("/api/leads", envioValido(email, { privacidad_version: "inventada", pide_seguimiento: "sí" }))
    expect(r.status).toBe(201)
    const lead = await base.lead.findFirstOrThrow({ where: { email } })
    expect(lead.aviso_version).toBeNull()
    expect(lead.consentimiento_seguimiento_at).toBeNull()
  })

  it("un envío de antes de la casilla queda sin constancia", async () => {
    const email = `api-viejo-${Date.now()}@example.com`
    expect((await postJson("/api/leads", envioValido(email))).status).toBe(201)
    const lead = await base.lead.findFirstOrThrow({ where: { email } })
    expect(lead.aviso_version).toBeNull()
  })

  it("una sesión creada con versión desconocida queda sin constancia", async () => {
    const antes = new Date()
    expect((await postJson("/api/wizard-session", { privacidad_version: "inventada" })).status).toBe(201)
    const sesion = await base.wizardSession.findFirstOrThrow({ where: { created_at: { gte: antes } } })
    expect(sesion.aviso_version).toBeNull()
  })

  it("versionPrivacidadConocida sólo acepta versiones del registro", () => {
    expect(versionPrivacidadConocida(PRIVACIDAD_VERSION)).toBe(PRIVACIDAD_VERSION)
    expect(versionPrivacidadConocida("toString")).toBeNull()
    expect(versionPrivacidadConocida(undefined)).toBeNull()
  })
})

describe("cron de purga", () => {
  it("rechaza la llamada sin el secreto", async () => {
    expect((await fetch(`${API}/api/cron/purge-wizard-sessions`)).status).toBe(401)
  })

  it("acepta la llamada con el secreto", async () => {
    const r = await fetch(`${API}/api/cron/purge-wizard-sessions`, { headers: { Authorization: "Bearer cron-de-pruebas" } })
    expect(r.status).toBe(200)
  })
})
