import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { base } from "../support/base"
import { ADMIN_PRUEBA } from "../support/entorno.mjs"
import { PUERTO_API } from "../support/vitest-servidor"
import { envioValido } from "../support/datos"
import type { ContactoInput } from "@/lib/comercial/contracts"

const API = `http://127.0.0.1:${PUERTO_API}`
let cookie = ""
const cookies = (r: Response) => r.headers.getSetCookie().map(c => c.split(";")[0]).join("; ")
const request = (path: string, method = "GET", body?: unknown, auth = cookie) => fetch(`${API}${path}`, { method, headers: { "Content-Type": "application/json", Cookie: auth }, ...(body ? { body: JSON.stringify(body) } : {}) })
function contacto(extra: Partial<ContactoInput> = {}): ContactoInput {
  return { nombre: `Persona ${randomUUID()}`, negocio: "Negocio sintético", origen: "Encuentro de prueba", email: null, telefono: null, canal: "sin_canal", etapa: "contacto_inicial", siguiente_accion: "Revisar notas del encuentro", siguiente_tipo: "interna", siguiente_fecha: "2026-11-01T16:00:00.000Z", llamada_confirmada_at: null, lead_id: null, wizard_session_id: null, nota: "Le mostré el producto; aún no inicia diagnóstico.", tipo: "registro", request_id: randomUUID(), version: 0, ...extra }
}
async function crear(input = contacto()) {
  const r = await request("/api/admin/contactos", "POST", input)
  expect(r.status, await r.clone().text()).toBe(201)
  return { input, saved: await r.json() }
}
beforeAll(async () => {
  const csrf = await request("/api/auth/csrf", "GET", undefined, "")
  const { csrfToken } = await csrf.json()
  const login = await fetch(`${API}/api/auth/callback/credentials`, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: cookies(csrf) }, body: new URLSearchParams({ ...ADMIN_PRUEBA, csrfToken, json: "true" }) })
  cookie = cookies(login)
  expect(cookie).toContain("next-auth.session-token")
})
afterAll(() => base.$disconnect())

describe("seguimiento desde primer contacto", () => {
  it("protege listado, detalle, búsqueda y escrituras", async () => {
    for (const [path, method] of [["/api/admin/contactos", "GET"], ["/api/admin/contactos", "POST"], ["/api/admin/contactos/inexistente", "GET"], ["/api/admin/contactos/inexistente", "PATCH"], ["/api/admin/contactos/referencias?q=QA", "GET"]]) {
      expect((await request(path, method, undefined, "")).status).toBe(401)
    }
  })
  it("crea sin canal ni diagnóstico, conserva contexto y hace idempotente un reintento", async () => {
    const count = await base.lead.count()
    const { input, saved } = await crear()
    expect(saved.lead_id).toBeNull()
    expect(saved.email).toBeNull()
    expect(saved.eventos).toHaveLength(1)
    expect(saved.eventos[0].nota).toBe(input.nota)
    expect(saved.siguiente_fecha).toBe(input.siguiente_fecha)
    const retry = await request("/api/admin/contactos", "POST", input)
    expect((await retry.json()).id).toBe(saved.id)
    expect(await base.eventoComercial.count({ where: { contacto_id: saved.id } })).toBe(1)
    expect(await base.lead.count()).toBe(count)
    const duplicado = await request("/api/admin/contactos", "POST", { ...input, request_id: randomUUID() })
    expect(duplicado.status).toBe(409)
    expect((await duplicado.json()).code).toBe("posible_duplicado")
    const confirmado = await request("/api/admin/contactos", "POST", { ...input, request_id: randomUUID(), confirmar_duplicado: true })
    expect(confirmado.status).toBe(201)
    expect((await confirmado.json()).id).not.toBe(saved.id)
  })
  it("rechaza acciones sin fecha, sin canal y reservas sin fecha verificada", async () => {
    for (const extra of [{ siguiente_fecha: null }, { siguiente_tipo: "email" as const }, { etapa: "videollamada_confirmada" as const, siguiente_tipo: "preparar" as const }]) {
      expect((await request("/api/admin/contactos", "POST", contacto(extra))).status).toBe(400)
    }
  })
  it("registra respuesta, exige revisar el siguiente paso y evita perder cambios simultáneos", async () => {
    const { input, saved } = await crear()
    const respuesta = { ...input, request_id: randomUUID(), tipo: "respuesta", etapa: "seguimiento", nota: "Respondió en persona, pidió revisar el diagnóstico." }
    expect((await request(`/api/admin/contactos/${saved.id}`, "PATCH", respuesta)).status).toBe(400)
    const cambio = { ...respuesta, siguiente_accion: "Preparar información que solicitó", siguiente_fecha: "2026-11-02T16:00:00.000Z" }
    expect((await request(`/api/admin/contactos/${saved.id}`, "PATCH", cambio)).status).toBe(200)
    expect((await request(`/api/admin/contactos/${saved.id}`, "PATCH", cambio)).status).toBe(200)
    expect((await request(`/api/admin/contactos/${saved.id}`, "PATCH", { ...cambio, request_id: randomUUID() })).status).toBe(409)
    const final = await (await request(`/api/admin/contactos/${saved.id}`)).json()
    expect(final.eventos).toHaveLength(2)
    expect(final.eventos.some((e: { nota: string }) => e.nota === input.nota)).toBe(true)
  })
  it("confirma llamada, cesa invitaciones y cancela acciones al declinar", async () => {
    const { input, saved } = await crear()
    const confirmada = { ...input, request_id: randomUUID(), etapa: "videollamada_confirmada", llamada_confirmada_at: "2026-11-04T16:00:00.000Z", siguiente_tipo: "preparar", siguiente_accion: "Preparar briefing", nota: "Reserva confirmada por el contacto para el miércoles." }
    expect((await request(`/api/admin/contactos/${saved.id}`, "PATCH", confirmada)).status).toBe(200)
    expect((await request(`/api/admin/contactos/${saved.id}`, "PATCH", { ...confirmada, request_id: randomUUID(), version: 1, siguiente_tipo: "invitar" })).status).toBe(400)
    expect((await request(`/api/admin/contactos/${saved.id}`, "PATCH", { ...confirmada, request_id: randomUUID(), version: 1, etapa: "declinado", siguiente_tipo: null, siguiente_fecha: null, siguiente_accion: null, nota: "Decidió no continuar." })).status).toBe(200)
    const final = await base.contactoComercial.findUniqueOrThrow({ where: { id: saved.id } })
    expect(final.siguiente_fecha).toBeNull()
    expect(final.etapa).toBe("declinado")
  })
  it("vincula avance explícitamente y conserva el contacto al completar el formulario", async () => {
    const sesionResponse = await request("/api/wizard-session", "POST", {}, "")
    const sessionCookie = cookies(sesionResponse)
    const sessionId = sessionCookie.split("=")[1]
    await request("/api/wizard-session", "PATCH", { paso_actual: 1, payload: { step1: { nombre: "QA vínculo" } }, nombre: "QA vínculo" }, sessionCookie)
    const { saved } = await crear(contacto({ wizard_session_id: sessionId, etapa: "diagnostico_pendiente" }))
    expect(saved.wizard_session.paso_actual).toBe(1)
    const leadResponse = await request("/api/leads", "POST", envioValido(`vinculo-${randomUUID()}@example.com`), sessionCookie)
    expect(leadResponse.status).toBe(201)
    const lead = await leadResponse.json()
    const final = await (await request(`/api/admin/contactos/${saved.id}`)).json()
    expect(final.lead_id).toBe(lead.id)
    expect(final.eventos.some((e: { tipo: string }) => e.tipo === "diagnostico")).toBe(true)
    expect(final.siguiente_accion).toBe(saved.siguiente_accion)
    expect((await request("/api/admin/contactos", "POST", contacto({ lead_id: lead.id }))).status).toBe(409)
  })
  it("abrir calendario no confirma una cita ni vuelve a activar un contacto declinado", async () => {
    const lead = await (await request("/api/leads", "POST", envioValido(`calendario-${randomUUID()}@example.com`), "")).json()
    const { saved, input } = await crear(contacto({ lead_id: lead.id }))
    const solicitud = await request(`/api/leads/${lead.id}/solicitar-llamada`, "POST", { via: "calendario" }, "")
    expect((await solicitud.json()).confirmada).toBe(false)
    const actual = await base.lead.findUniqueOrThrow({ where: { id: lead.id } })
    expect(actual.llamada_agendada_at).toBeNull()
    expect(actual.llamada_confirmada_at).toBeNull()
    expect(actual.llamada_solicitada_at).not.toBeNull()
    const c = await base.contactoComercial.findUniqueOrThrow({ where: { id: saved.id } })
    expect(c.etapa).toBe("intervencion_humana")
    expect(c.siguiente_tipo).toBe("interna")
    expect((await request(`/api/leads/${lead.id}`, "PATCH", { estado_pipeline: "llamada_agendada" })).status).toBe(400)
    await request(`/api/admin/contactos/${saved.id}`, "PATCH", { ...input, request_id: randomUUID(), version: c.version, etapa: "declinado", siguiente_accion: null, siguiente_tipo: null, siguiente_fecha: null })
    await request(`/api/leads/${lead.id}/solicitar-llamada`, "POST", { via: "calendario" }, "")
    const cerrado = await base.contactoComercial.findUniqueOrThrow({ where: { id: saved.id } })
    expect(cerrado.etapa).toBe("declinado")
    expect(cerrado.siguiente_fecha).toBeNull()
  })
  it("la purga de un borrador mantiene contacto e historial", async () => {
    const sesion = await base.wizardSession.create({ data: { id: randomUUID(), purge_at: new Date(Date.now() + 86_400_000) } })
    const { saved } = await crear(contacto({ wizard_session_id: sesion.id }))
    await base.wizardSession.delete({ where: { id: sesion.id } })
    const c = await base.contactoComercial.findUniqueOrThrow({ where: { id: saved.id }, include: { eventos: true } })
    expect(c.wizard_session_id).toBeNull()
    expect(c.eventos).toHaveLength(1)
    expect(c.siguiente_accion).toBeTruthy()
  })
})
