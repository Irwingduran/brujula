// Seguimiento de clientes (PR3) contra la base real: el consentimiento como
// única fuente de verdad, el relleno de lo que ya existía, y las reglas que
// evitan tareas y borradores duplicados.
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"
import { randomUUID } from "node:crypto"
import { base } from "../support/base"
import { PUERTO_API } from "../support/vitest-servidor"
import { envioValido } from "../support/datos"

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../support/base")).base }))
import {
  canalesDeLaCasilla,
  consentimientosDe,
  otorgarConsentimiento,
  revocarConsentimiento,
  tieneConsentimiento,
} from "@/lib/agentes/consentimiento"
import { backfillConsentimientos } from "@/lib/agentes/backfill-consentimientos"
import { asegurarContactoDeLead } from "@/lib/comercial/events"

const API = `http://127.0.0.1:${PUERTO_API}`

async function lead(extra: Record<string, unknown> = {}) {
  return base.lead.create({
    data: {
      nombre: "Rosa de prueba",
      email: `seguimiento-${randomUUID()}@example.com`,
      industria: "servicios",
      tamano_empresa: "2_5",
      dolores_principales: ["ventas"],
      herramientas_actuales: ["whatsapp"],
      presupuesto: "no_se",
      urgencia: "explorando",
      nombre_negocio: "Panadería La Espiga",
      ...extra,
    },
  })
}

async function contacto(extra: Record<string, unknown> = {}) {
  return base.contactoComercial.create({
    data: {
      nombre: "Rosa de prueba",
      negocio: "Panadería La Espiga",
      origen: "prueba",
      etapa: "diagnostico_completo",
      siguiente_accion: "Revisar",
      siguiente_tipo: "interna",
      siguiente_fecha: new Date(),
      ...extra,
    },
  })
}

afterAll(() => base.$disconnect())

describe("consentimiento por canal", () => {
  it("sin filas no hay permiso, y una fila otorgada sí", async () => {
    const c = await contacto()
    expect(await tieneConsentimiento(c.id, "email")).toBe(false)
    expect(await tieneConsentimiento(c.id, "whatsapp")).toBe(false)

    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "admin" })
    expect(await tieneConsentimiento(c.id, "email")).toBe(true)
    // El permiso es por canal: el correo no abre WhatsApp.
    expect(await tieneConsentimiento(c.id, "whatsapp")).toBe(false)
  })

  it("respeta revocado_at y no borra nada", async () => {
    const c = await contacto()
    await otorgarConsentimiento({ contacto_id: c.id, canal: "whatsapp", fuente: "wizard" })
    expect(await tieneConsentimiento(c.id, "whatsapp")).toBe(true)

    const bajas = await revocarConsentimiento(c.id, "whatsapp")
    expect(bajas).toBe(1)
    expect(await tieneConsentimiento(c.id, "whatsapp")).toBe(false)
    // Queda la constancia de las dos cosas: hubo permiso y se retiró.
    const filas = await base.consentimiento.findMany({ where: { contacto_id: c.id, canal: "whatsapp" } })
    expect(filas).toHaveLength(2)
    expect(filas.every((f) => f.revocado_at !== null)).toBe(true)
  })

  it("si vuelve a dar permiso después de la baja, gana el permiso nuevo", async () => {
    const c = await contacto()
    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "wizard" })
    await revocarConsentimiento(c.id, "email")
    expect(await tieneConsentimiento(c.id, "email")).toBe(false)

    await otorgarConsentimiento({
      contacto_id: c.id,
      canal: "email",
      fuente: "admin",
      otorgado_at: new Date(Date.now() + 1000),
    })
    expect(await tieneConsentimiento(c.id, "email")).toBe(true)
  })

  it("otorgar dos veces lo mismo no apila constancias", async () => {
    const c = await contacto()
    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "wizard" })
    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "wizard" })
    expect(await base.consentimiento.count({ where: { contacto_id: c.id, canal: "email" } })).toBe(1)
  })

  it("consentimientosDe resume los dos canales para la ficha", async () => {
    const c = await contacto()
    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "wizard" })
    const resumen = await consentimientosDe(c.id)
    expect(resumen.email.vigente).toBe(true)
    expect(resumen.email.fuente).toBe("wizard")
    expect(resumen.whatsapp).toEqual({ vigente: false, otorgado_at: null, fuente: null })
  })

  it("la casilla concede correo siempre, y WhatsApp solo con teléfono", () => {
    expect(canalesDeLaCasilla({ telefono: null })).toEqual(["email"])
    expect(canalesDeLaCasilla({ telefono: "8112345678" })).toEqual(["email", "whatsapp"])
  })
})

describe("el wizard deja constancia en la tabla nueva", () => {
  it("con la casilla marcada nace la fila de correo, y sin casilla no nace ninguna", async () => {
    const conCasilla = `casilla-si-${Date.now()}@example.com`
    const r = await fetch(`${API}/api/leads`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        envioValido(conCasilla, { privacidad_version: "2026-10-05", pide_seguimiento: true }),
      ),
    })
    expect(r.status).toBe(201)
    const guardado = await base.lead.findFirstOrThrow({ where: { email: conCasilla } })
    expect(guardado.consentimiento_seguimiento_at).not.toBeNull()

    const filas = await base.consentimiento.findMany({ where: { lead_id: guardado.id } })
    expect(filas).toHaveLength(1)
    expect(filas[0]).toMatchObject({ canal: "email", finalidad: "seguimiento_plan", fuente: "wizard" })
    expect(filas[0].version_aviso).toBe("2026-10-05")

    const sinCasilla = `casilla-no-${Date.now()}@example.com`
    expect((await fetch(`${API}/api/leads`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(envioValido(sinCasilla)),
    })).status).toBe(201)
    const otro = await base.lead.findFirstOrThrow({ where: { email: sinCasilla } })
    expect(await base.consentimiento.count({ where: { lead_id: otro.id } })).toBe(0)
  })
})

describe("relleno de los consentimientos que ya existían", () => {
  beforeEach(async () => {
    await base.consentimiento.deleteMany({ where: { fuente: "migracion" } })
  })

  it("en ensayo no escribe nada", async () => {
    const l = await lead({ consentimiento_seguimiento_at: new Date(), aviso_version: "2026-10-05" })
    const r = await backfillConsentimientos()
    expect(r.creados.email).toBeGreaterThanOrEqual(1)
    expect(await base.consentimiento.count({ where: { lead_id: l.id } })).toBe(0)
  })

  it("crea una fila por canal según el teléfono, y es idempotente", async () => {
    const sinTelefono = await lead({ consentimiento_seguimiento_at: new Date(), aviso_version: "2026-10-05" })
    const conTelefono = await lead({
      consentimiento_seguimiento_at: new Date(),
      aviso_version: "2026-10-05",
      telefono: "8112345678",
    })

    await backfillConsentimientos({ aplicar: true })
    const deSinTelefono = await base.consentimiento.findMany({ where: { lead_id: sinTelefono.id } })
    const deConTelefono = await base.consentimiento.findMany({ where: { lead_id: conTelefono.id } })
    expect(deSinTelefono.map((f) => f.canal)).toEqual(["email"])
    expect(deConTelefono.map((f) => f.canal).sort()).toEqual(["email", "whatsapp"])
    expect(deSinTelefono[0]).toMatchObject({ fuente: "migracion", version_aviso: "2026-10-05" })

    // Volver a correrlo no duplica.
    const segunda = await backfillConsentimientos({ aplicar: true })
    expect(segunda.creados).toEqual({ email: 0, whatsapp: 0 })
    expect(await base.consentimiento.count({ where: { lead_id: conTelefono.id } })).toBe(2)
  })

  it("no toca la columna original del lead", async () => {
    const otorgado = new Date("2026-11-01T10:00:00.000Z")
    const l = await lead({ consentimiento_seguimiento_at: otorgado, aviso_version: "2026-10-05" })
    await backfillConsentimientos({ aplicar: true })
    const despues = await base.lead.findUniqueOrThrow({ where: { id: l.id } })
    expect(despues.consentimiento_seguimiento_at?.toISOString()).toBe(otorgado.toISOString())
    const fila = await base.consentimiento.findFirstOrThrow({ where: { lead_id: l.id, canal: "email" } })
    expect(fila.otorgado_at.toISOString()).toBe(otorgado.toISOString())
  })

  it("un lead sin casilla se queda sin filas", async () => {
    const l = await lead()
    await backfillConsentimientos({ aplicar: true })
    expect(await base.consentimiento.count({ where: { lead_id: l.id } })).toBe(0)
  })
})

describe("el contacto como eje del cliente", () => {
  it("lo crea si falta, es idempotente y no duplica el evento", async () => {
    const l = await lead()
    const primero = await asegurarContactoDeLead(l.id)
    expect(primero?.lead_id).toBe(l.id)
    const segundo = await asegurarContactoDeLead(l.id)
    expect(segundo?.id).toBe(primero?.id)
    expect(await base.contactoComercial.count({ where: { lead_id: l.id } })).toBe(1)
    const eventos = await base.eventoComercial.findMany({ where: { contacto_id: primero!.id } })
    expect(eventos).toHaveLength(1)
    expect(eventos[0].autor_tipo).toBe("sistema")
  })

  it("adopta el consentimiento migrado que estaba sin contacto", async () => {
    const l = await lead({ consentimiento_seguimiento_at: new Date(), aviso_version: "2026-10-05" })
    await backfillConsentimientos({ aplicar: true })
    const huerfano = await base.consentimiento.findFirstOrThrow({ where: { lead_id: l.id } })
    expect(huerfano.contacto_id).toBeNull()

    const c = await asegurarContactoDeLead(l.id)
    // Sin la adopción, el permiso quedaría huérfano y Lisboa creería que no hay.
    expect(await tieneConsentimiento(c!.id, "email")).toBe(true)
  })

  it("con un lead inexistente no inventa nada", async () => {
    expect(await asegurarContactoDeLead("no-existe")).toBeNull()
  })
})

describe("reglas que evitan duplicados", () => {
  const tarea = (contactoId: string, extra: Record<string, unknown> = {}) => ({
    contacto_id: contactoId,
    tipo: "post_diagnostico",
    vence_at: new Date(),
    motivo: "Terminó el diagnóstico",
    creada_por: "sistema",
    origen_evento: "diagnostico:abc",
    ...extra,
  })

  it("no deja dos tareas por el mismo hecho", async () => {
    const c = await contacto()
    await base.tareaSeguimiento.create({ data: tarea(c.id) })
    await expect(base.tareaSeguimiento.create({ data: tarea(c.id) })).rejects.toThrow()
    // Otro hecho sí puede crear otra tarea del mismo tipo.
    await base.tareaSeguimiento.create({ data: tarea(c.id, { origen_evento: "diagnostico:xyz" }) })
    expect(await base.tareaSeguimiento.count({ where: { contacto_id: c.id } })).toBe(2)
  })

  it("con origen_evento nulo el unique NO protege: hay que revisarlo en código", async () => {
    const c = await contacto()
    await base.tareaSeguimiento.create({ data: tarea(c.id, { origen_evento: null }) })
    await base.tareaSeguimiento.create({ data: tarea(c.id, { origen_evento: null }) })
    // Postgres admite varios NULL en un índice único. Queda constancia de por
    // qué PR4 y PR6 tienen que revisar el duplicado antes de crear la tarea.
    expect(await base.tareaSeguimiento.count({ where: { contacto_id: c.id, origen_evento: null } })).toBe(2)
  })

  it("el request_id de un borrador es único", async () => {
    const c = await contacto()
    const datos = {
      contacto_id: c.id,
      canal: "whatsapp",
      texto: "Hola, Rosa",
      motivo: "Día 1",
      autor_agente: "lisboa",
      request_id: `req-${randomUUID()}`,
    }
    await base.borrador.create({ data: datos })
    await expect(base.borrador.create({ data: { ...datos } })).rejects.toThrow()
  })

  it("un borrador no se marca enviado solo por estar aprobado", async () => {
    const c = await contacto()
    const b = await base.borrador.create({
      data: {
        contacto_id: c.id,
        canal: "email",
        asunto: "Tu plan",
        texto: "Hola",
        motivo: "Día 1",
        autor_agente: "lisboa",
        estado: "aprobado",
        aprobado_at: new Date(),
        aprobado_por: "user-1",
      },
    })
    expect(b.enviado_at).toBeNull()
    expect(b.enviado_por).toBeNull()
  })

  it("un módulo sin precio se queda sin precio y apagado", async () => {
    const m = await base.modulo.create({
      data: { clave: `modulo-${randomUUID().slice(0, 8)}`, nombre: "[POR DEFINIR] Módulo 1" },
    })
    expect(m.precio_centavos).toBeNull()
    expect(m.activo).toBe(false)
    expect(m.moneda).toBe("MXN")
  })
})

describe("el esquema del contacto acepta los campos nuevos", () => {
  it("guarda trato, origen_tipo y el resto desde la API del panel", async () => {
    const { ContactoSchema } = await import("@/lib/comercial/contracts")
    const base_ = {
      nombre: "Rosa",
      negocio: "Panadería",
      origen: "Expo",
      email: null,
      telefono: null,
      canal: "sin_canal" as const,
      etapa: "contacto_inicial" as const,
      siguiente_accion: "Revisar",
      siguiente_tipo: "interna" as const,
      siguiente_fecha: "2026-12-05T16:00:00.000Z",
      llamada_confirmada_at: null,
      lead_id: null,
      wizard_session_id: null,
      nota: "Primer encuentro",
      tipo: "registro" as const,
      request_id: randomUUID(),
      version: 0,
    }
    expect(ContactoSchema.safeParse({ ...base_, trato: "tu", origen_tipo: "evento", evento_nombre: "Expo Pyme 2026" }).success).toBe(true)
    // Null tiene que pasar: el panel manda de vuelta lo que cargó.
    expect(ContactoSchema.safeParse({ ...base_, trato: null, origen_tipo: null, zona_horaria: null }).success).toBe(true)
    // Y sin los campos también, porque son opcionales.
    expect(ContactoSchema.safeParse(base_).success).toBe(true)
    // Un trato inventado no.
    expect(ContactoSchema.safeParse({ ...base_, trato: "vos" }).success).toBe(false)
    expect(ContactoSchema.safeParse({ ...base_, origen_tipo: "telepatia" }).success).toBe(false)
  })
})
