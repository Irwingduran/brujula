// B3 — La purga, contra la base real. Las dos tablas crecen solas (la bitácora
// escribe una fila por llamada) y ninguna tenía retención.
import { afterEach, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { base } from "../support/base"
import { PUERTO_API } from "../support/vitest-servidor"

const API = `http://127.0.0.1:${PUERTO_API}`
const SECRETO = "cron-de-pruebas"

const purgar = (
  { token = SECRETO, lote, maxMs }: { token?: string | null; lote?: number; maxMs?: number } = {},
) => {
  const params = new URLSearchParams()
  if (lote) params.set("lote", String(lote))
  if (maxMs) params.set("max_ms", String(maxMs))
  const query = params.toString() ? `?${params}` : ""
  return fetch(`${API}/api/cron/purge-agentes${query}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
}

const haceDias = (dias: number) => new Date(Date.now() - dias * 24 * 60 * 60 * 1000)

async function bitacora(dias: number, cuantas = 1) {
  await base.auditoriaAgente.createMany({
    data: Array.from({ length: cuantas }, () => ({
      agente: "lisboa",
      accion: "prueba.purga",
      resultado: "ok",
      created_at: haceDias(dias),
    })),
  })
}

async function idempotencia(dias: number, cuantas = 1) {
  await base.idempotenciaAgente.createMany({
    data: Array.from({ length: cuantas }, () => ({
      agente: "lisboa",
      request_id: `purga-${randomUUID()}`,
      accion: "prueba.purga",
      input_hash: "x",
      estado: "completada",
      status_http: 201,
      respuesta: {},
      created_at: haceDias(dias),
    })),
  })
}

afterEach(async () => {
  await base.auditoriaAgente.deleteMany({ where: { accion: "prueba.purga" } })
  await base.idempotenciaAgente.deleteMany({ where: { accion: "prueba.purga" } })
  await base.agenteCredencial.deleteMany({ where: { nombre: { contains: "purga" } } })
})

describe("la purga está protegida como el otro cron", () => {
  it("sin header 401, con secreto equivocado 401, con el correcto 200", async () => {
    expect((await purgar({ token: null })).status).toBe(401)
    expect((await purgar({ token: "otro-secreto" })).status).toBe(401)
    expect((await purgar({ token: "cron-de-prueba" })).status).toBe(401)
    expect((await purgar()).status).toBe(200)
  })
})

describe("borra solo lo vencido", () => {
  it("con la retención sugerida: bitácora 90 días, idempotencia 7", async () => {
    await bitacora(120) // vencida
    await bitacora(10) // viva
    await idempotencia(30) // vencida
    await idempotencia(2) // viva

    const r = await purgar()
    expect(r.status).toBe(200)
    const cuerpo = await r.json()
    expect(cuerpo.ok).toBe(true)
    expect(cuerpo.purged.auditoria).toBeGreaterThanOrEqual(1)
    expect(cuerpo.purged.idempotencia).toBeGreaterThanOrEqual(1)

    const quedanBitacora = await base.auditoriaAgente.findMany({ where: { accion: "prueba.purga" } })
    const quedanIdem = await base.idempotenciaAgente.findMany({ where: { accion: "prueba.purga" } })
    expect(quedanBitacora).toHaveLength(1)
    expect(quedanIdem).toHaveLength(1)
    // La que queda es la reciente.
    expect(quedanBitacora[0].created_at.getTime()).toBeGreaterThan(haceDias(30).getTime())
    expect(quedanIdem[0].created_at.getTime()).toBeGreaterThan(haceDias(7).getTime())
  })

  it("respeta el lote y da varias vueltas", async () => {
    await bitacora(120, 7)
    const r = await purgar({ lote: 2 })
    expect(r.status).toBe(200)
    expect((await r.json()).purged.auditoria).toBe(7)
    expect(await base.auditoriaAgente.count({ where: { accion: "prueba.purga" } })).toBe(0)
  })

  it("se lleva las reservas en curso ya caducadas", async () => {
    await base.idempotenciaAgente.create({
      data: {
        agente: "lisboa",
        request_id: `purga-${randomUUID()}`,
        accion: "prueba.purga",
        input_hash: "x",
        estado: "en_curso",
        created_at: haceDias(30),
      },
    })
    await purgar()
    expect(await base.idempotenciaAgente.count({ where: { accion: "prueba.purga" } })).toBe(0)
  })

  it("no toca las credenciales", async () => {
    const credencial = await base.agenteCredencial.create({
      data: {
        agente: "lisboa",
        nombre: "credencial de purga",
        token_hash: `hash-${randomUUID()}`,
        prefijo: "abc12345",
        permisos: ["fichas:read"],
        created_at: haceDias(500),
      },
    })
    await purgar()
    expect(await base.agenteCredencial.findUnique({ where: { id: credencial.id } })).not.toBeNull()
  })

  it("sin nada vencido no borra nada", async () => {
    await bitacora(1)
    await idempotencia(1)
    const cuerpo = await (await purgar()).json()
    expect(cuerpo.purged).toEqual({ auditoria: 0, idempotencia: 0 })
    expect(cuerpo.truncado).toBe(false)
  })
})

// B-3 — `lote` y `max_ms` entran por la URL. Un `lote=-1` haría que el DELETE
// con LIMIT negativo falle, y un `max_ms` enorme dejaría la función corriendo
// hasta que la corte el runtime.
describe("los parámetros de la URL van acotados", () => {
  it("un lote negativo, cero o enorme usa el de por defecto en vez de reventar", async () => {
    await bitacora(120, 3)
    for (const lote of ["-1", "0", "999999", "abc", "2.5"]) {
      const r = await fetch(`${API}/api/cron/purge-agentes?lote=${lote}`, {
        headers: { Authorization: `Bearer ${SECRETO}` },
      })
      expect(r.status, `lote=${lote}`).toBe(200)
      expect((await r.json()).ok).toBe(true)
    }
    // Y con el primero ya se llevó las vencidas.
    expect(await base.auditoriaAgente.count({ where: { accion: "prueba.purga" } })).toBe(0)
  })

  it("un max_ms fuera de rango también", async () => {
    await bitacora(120, 2)
    for (const maxMs of ["-5", "0", "999999999", "x"]) {
      const r = await fetch(`${API}/api/cron/purge-agentes?max_ms=${maxMs}`, {
        headers: { Authorization: `Bearer ${SECRETO}` },
      })
      expect(r.status, `max_ms=${maxMs}`).toBe(200)
    }
  })

  it("un lote válido sigue respetándose", async () => {
    await bitacora(120, 5)
    const r = await purgar({ lote: 2 })
    expect((await r.json()).purged.auditoria).toBe(5)
  })
})
