import { createHash, randomBytes } from "node:crypto"
import { afterAll, describe, expect, it } from "vitest"
import { base } from "../support/base"
import { PUERTO_API } from "../support/vitest-servidor"

const API = `http://127.0.0.1:${PUERTO_API}`

afterAll(() => base.$disconnect())

async function leadConToken() {
  const lead = await base.lead.create({
    data: {
      nombre: "Estado Validación",
      email: `estado-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`,
      industria: "servicios",
      tamano_empresa: "2_5",
      dolores_principales: ["ventas"],
      herramientas_actuales: ["whatsapp"],
      presupuesto: "no_se",
      urgencia: "explorando",
    },
  })
  const token = randomBytes(32).toString("base64url")
  await base.publicResultAccess.create({
    data: { token_hash: createHash("sha256").update(token).digest("hex"), lead_id: lead.id },
  })
  return { lead, token }
}

const estadoDe = (token: string) => fetch(`${API}/api/resultado/${token}/estado`)

describe("GET /api/resultado/{token}/estado", () => {
  it("un token inválido responde 404", async () => {
    expect((await estadoDe("x".repeat(43))).status).toBe(404)
  })

  it("sin validación de por medio la fase es directo", async () => {
    const { token } = await leadConToken()
    const r = await estadoDe(token)
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ fase: "directo" })
  })

  it("con el encargo recién enviado la fase es validando", async () => {
    const { lead, token } = await leadConToken()
    await base.validacion.create({
      data: { lead_id: lead.id, version_catalogo: 4, enviado: {}, estado: "enviada", enviado_at: new Date() },
    })
    expect(await (await estadoDe(token)).json()).toMatchObject({ fase: "validando" })
  })

  it("pasados 5 minutos sin respuesta la fase cae a provisional por timeout", async () => {
    const { lead, token } = await leadConToken()
    await base.validacion.create({
      data: {
        lead_id: lead.id,
        version_catalogo: 4,
        enviado: {},
        estado: "enviada",
        enviado_at: new Date(Date.now() - 6 * 60 * 1000),
      },
    })
    expect(await (await estadoDe(token)).json()).toMatchObject({ fase: "provisional", motivo: "timeout" })
    // El aviso al admin quedó marcado una sola vez (sin correo configurado,
    // pero con constancia para no repetirlo).
    const v = await base.validacion.findFirstOrThrow({ where: { lead_id: lead.id } })
    expect(v.aviso_admin_at).not.toBeNull()
  })

  it("con el resultado publicado la fase es validado", async () => {
    const { lead, token } = await leadConToken()
    await base.validacion.create({
      data: {
        lead_id: lead.id,
        version_catalogo: 4,
        enviado: {},
        estado: "publicada",
        recibido_at: new Date(),
        publicado_at: new Date(),
        resultado: { version: 1, veredicto: "confirmado", componentes: [{ componente: "sin_resenas", estado: "sano" }] },
      },
    })
    expect(await (await estadoDe(token)).json()).toMatchObject({ fase: "validado" })
  })
})
