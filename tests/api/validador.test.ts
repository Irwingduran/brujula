import { afterAll, describe, expect, it } from "vitest"
import { base } from "../support/base"
import { PUERTO_API } from "../support/vitest-servidor"

const API = `http://127.0.0.1:${PUERTO_API}`
const TOKEN = "validador-de-pruebas"

afterAll(() => base.$disconnect())

async function nuevaValidacion() {
  const lead = await base.lead.create({
    data: {
      nombre: "Prueba Validador",
      email: `validador-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`,
      industria: "servicios",
      tamano_empresa: "2_5",
      dolores_principales: ["ventas"],
      herramientas_actuales: ["whatsapp"],
      presupuesto: "no_se",
      urgencia: "explorando",
    },
  })
  const validacion = await base.validacion.create({
    data: { lead_id: lead.id, version_catalogo: 4, enviado: { id: "x" } },
  })
  return validacion.id
}

const postResultado = (id: string, body: unknown, token: string | null = TOKEN) =>
  fetch(`${API}/api/validador/${id}/resultado`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  })

describe("camino de regreso del validador", () => {
  it("sin token responde 401", async () => {
    const id = await nuevaValidacion()
    expect((await postResultado(id, { version: 1 }, null)).status).toBe(401)
  })

  it("con token inválido responde 401 y no guarda nada", async () => {
    const id = await nuevaValidacion()
    expect((await postResultado(id, { version: 1 }, "otro-token")).status).toBe(401)
    const v = await base.validacion.findUniqueOrThrow({ where: { id } })
    expect(v.recibido_at).toBeNull()
    expect(v.estado).toBe("pendiente")
  })

  it("una validación desconocida responde 404", async () => {
    expect((await postResultado("no-existe", { version: 1 })).status).toBe(404)
  })

  it("un cuerpo sin versión responde 422", async () => {
    const id = await nuevaValidacion()
    expect((await postResultado(id, { conciliacion: [] })).status).toBe(422)
  })

  it("un cuerpo que no es JSON responde 422", async () => {
    const id = await nuevaValidacion()
    expect((await postResultado(id, "esto no es json")).status).toBe(422)
  })

  it("guarda el resultado crudo y lo deja como lectura paralela", async () => {
    const id = await nuevaValidacion()
    const cuerpo = {
      version: 4,
      duracion_s: 12,
      conciliacion: [{ componente: "sin_google_business", estado: "confirmado" }],
    }
    const r = await postResultado(id, cuerpo)
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ ok: true, estado: "recibida", revision_pendiente: true })

    const v = await base.validacion.findUniqueOrThrow({ where: { id } })
    expect(v.estado).toBe("recibida")
    expect(v.recibido_at).not.toBeNull()
    expect(v.duracion_s).toBe(12)
    expect(v.resultado_raw).toEqual(cuerpo)
    // Lectura paralela: nadie lo aprobó todavía.
    expect(v.revisado_at).toBeNull()
  })

  it("un en_espera no cierra la validación y el resultado real entra después", async () => {
    const id = await nuevaValidacion()
    const espera = await postResultado(id, { version: 1, veredicto: "en_espera", motivoEspera: "payload truncado" })
    expect(espera.status).toBe(200)
    expect(await espera.json()).toMatchObject({ ok: true, estado: "en_espera", revision_pendiente: false })

    let v = await base.validacion.findUniqueOrThrow({ where: { id } })
    expect(v.estado).toBe("en_espera")
    expect(v.recibido_at).toBeNull()
    expect((v.resultado_raw as { motivoEspera: string }).motivoEspera).toBe("payload truncado")

    // El resultado real no choca con el 409 y cierra como siempre.
    const final = await postResultado(id, { version: 1, veredicto: "diagnostico_confiable" })
    expect(final.status).toBe(200)
    v = await base.validacion.findUniqueOrThrow({ where: { id } })
    expect(v.estado).toBe("recibida")
    expect(v.recibido_at).not.toBeNull()
    expect((v.resultado_raw as { veredicto: string }).veredicto).toBe("diagnostico_confiable")
  })

  it("tras un resultado final, hasta un en_espera responde 409", async () => {
    const id = await nuevaValidacion()
    expect((await postResultado(id, { version: 1 })).status).toBe(200)
    expect((await postResultado(id, { version: 1, veredicto: "en_espera" })).status).toBe(409)
  })

  const RESULTADO_COMPLETO = {
    version: 1,
    veredicto: "confirmado",
    validadoAt: "2026-11-22T17:11:16Z",
    componentes: [
      {
        componente: "sin_presencia_digital",
        estado: "sano",
        fuerza: null,
        accionSugerida: "Sin acción.",
        evidenciaExterna: { tono: "good", estado: "sano", productores: [], criteriosDescartados: [] },
        evidenciaInterna: { presente: false },
        correlacionadoCon: ["sin_google_business"],
        discrepanciaDeGrado: null,
      },
    ],
    descartados: [],
    versionCatalogo: 4,
  }

  it("un resultado con componentes se publica solo (publicación automática)", async () => {
    const id = await nuevaValidacion()
    const r = await postResultado(id, RESULTADO_COMPLETO)
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ ok: true, estado: "publicada", revision_pendiente: false })

    const v = await base.validacion.findUniqueOrThrow({ where: { id } })
    expect(v.estado).toBe("publicada")
    expect(v.publicado_at).not.toBeNull()
    expect((v.resultado as { veredicto: string }).veredicto).toBe("confirmado")
  })

  it("en modo manual el resultado queda recibido hasta el botón del admin", async () => {
    await base.ajuste.upsert({
      where: { clave: "publicacion_automatica" },
      update: { valor: "0" },
      create: { clave: "publicacion_automatica", valor: "0" },
    })
    try {
      const id = await nuevaValidacion()
      const r = await postResultado(id, RESULTADO_COMPLETO)
      expect(r.status).toBe(200)
      expect(await r.json()).toMatchObject({ ok: true, estado: "recibida", revision_pendiente: true })
      const v = await base.validacion.findUniqueOrThrow({ where: { id } })
      expect(v.publicado_at).toBeNull()
    } finally {
      await base.ajuste.delete({ where: { clave: "publicacion_automatica" } })
    }
  })

  it("un resultado final SIN componentes nunca se publica solo", async () => {
    const id = await nuevaValidacion()
    const r = await postResultado(id, { version: 1, veredicto: "confirmado", componentes: [] })
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ estado: "recibida", revision_pendiente: true })
  })

  it("el payload se recoge por GET con huella, sólo con el token", async () => {
    const lead = await base.lead.findFirstOrThrow({ where: { nombre: "Prueba Validador" } })
    const validacion = await base.validacion.create({
      data: {
        lead_id: lead.id,
        version_catalogo: 4,
        // Una fila varada de antes del 23 nov: id vacío dentro del payload.
        enviado: { id: "", negocioId: lead.id, interno: { sintomas: [{ evidencia: "x".repeat(500) }] } },
      },
    })
    const sinToken = await fetch(`${API}/api/validador/${validacion.id}/payload`)
    expect(sinToken.status).toBe(401)
    expect((await fetch(`${API}/api/validador/no-existe/payload`, { headers: { Authorization: `Bearer ${TOKEN}` } })).status).toBe(404)

    const r = await fetch(`${API}/api/validador/${validacion.id}/payload`, { headers: { Authorization: `Bearer ${TOKEN}` } })
    expect(r.status).toBe(200)
    const cuerpo = await r.text()
    // La huella firma exactamente el cuerpo servido, y el id viene corregido.
    const { createHash } = await import("node:crypto")
    expect(r.headers.get("x-payload-sha256")).toBe(createHash("sha256").update(cuerpo).digest("hex"))
    const payload = JSON.parse(cuerpo)
    expect(payload.id).toBe(validacion.id)
    expect(payload.interno.sintomas[0].evidencia.length).toBe(500)
  })

  it("un segundo envío responde 409 y conserva el primero", async () => {
    const id = await nuevaValidacion()
    expect((await postResultado(id, { version: 4, nota: "primero" })).status).toBe(200)
    const segundo = await postResultado(id, { version: 4, nota: "segundo" })
    expect(segundo.status).toBe(409)
    const v = await base.validacion.findUniqueOrThrow({ where: { id } })
    expect((v.resultado_raw as { nota: string }).nota).toBe("primero")
  })
})
