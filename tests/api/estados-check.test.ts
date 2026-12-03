// C3 — Los CHECK contra la base real: un valor fuera de lista tiene que
// rebotar, y los válidos (incluido NULL donde aplica) tienen que pasar.
import { afterEach, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { base } from "../support/base"

const MARCA = "prueba de CHECK"

async function contacto(extra: Record<string, unknown> = {}) {
  return base.contactoComercial.create({
    data: {
      nombre: `Rosa de prueba ${randomUUID().slice(0, 8)}`,
      negocio: "Panadería de prueba",
      origen: MARCA,
      etapa: "contacto_inicial",
      siguiente_accion: "Revisar",
      siguiente_tipo: "interna",
      siguiente_fecha: new Date(),
      ...extra,
    },
  })
}

const tarea = (contactoId: string, extra: Record<string, unknown> = {}) => ({
  contacto_id: contactoId,
  tipo: "post_diagnostico",
  vence_at: new Date(),
  motivo: "Prueba",
  creada_por: "sistema",
  origen_evento: `check:${randomUUID()}`,
  ...extra,
})

const borrador = (contactoId: string, extra: Record<string, unknown> = {}) => ({
  contacto_id: contactoId,
  canal: "whatsapp",
  texto: "Hola",
  motivo: "Prueba",
  autor_agente: "lisboa",
  ...extra,
})

afterEach(async () => {
  const contactos = await base.contactoComercial.findMany({ where: { origen: MARCA }, select: { id: true } })
  const ids = contactos.map((c) => c.id)
  if (ids.length) {
    await base.senalAgente.deleteMany({ where: { contacto_id: { in: ids } } })
    await base.borrador.deleteMany({ where: { contacto_id: { in: ids } } })
    await base.tareaSeguimiento.deleteMany({ where: { contacto_id: { in: ids } } })
    await base.planModulo.deleteMany({ where: { plan: { contacto_id: { in: ids } } } })
    await base.plan.deleteMany({ where: { contacto_id: { in: ids } } })
    await base.consentimiento.deleteMany({ where: { contacto_id: { in: ids } } })
    await base.eventoComercial.deleteMany({ where: { contacto_id: { in: ids } } })
    await base.contactoComercial.deleteMany({ where: { id: { in: ids } } })
  }
  await base.modulo.deleteMany({ where: { clave: { startsWith: "check-" } } })
})

describe("un valor fuera de lista no entra", () => {
  it("Consentimiento: canal, finalidad y fuente", async () => {
    const c = await contacto()
    const valido = {
      contacto_id: c.id,
      canal: "email",
      finalidad: "seguimiento_plan",
      fuente: "wizard",
      otorgado_at: new Date(),
    }
    await base.consentimiento.create({ data: valido })
    for (const malo of [
      { ...valido, canal: "telegram" },
      { ...valido, finalidad: "promociones" },
      { ...valido, fuente: "inventada" },
    ]) {
      await expect(base.consentimiento.create({ data: malo }), JSON.stringify(malo)).rejects.toThrow()
    }
  })

  it("TareaSeguimiento: tipo y estado", async () => {
    const c = await contacto()
    await base.tareaSeguimiento.create({ data: tarea(c.id) })
    await expect(base.tareaSeguimiento.create({ data: tarea(c.id, { tipo: "cumpleanos" }) })).rejects.toThrow()
    await expect(base.tareaSeguimiento.create({ data: tarea(c.id, { estado: "Pendiente" }) })).rejects.toThrow()
  })

  it("Borrador: canal, estado y autor_agente", async () => {
    const c = await contacto()
    await base.borrador.create({ data: borrador(c.id) })
    await expect(base.borrador.create({ data: borrador(c.id, { canal: "sms" }) })).rejects.toThrow()
    // Este es el caso del comentario: un acento o una letra de más.
    await expect(base.borrador.create({ data: borrador(c.id, { estado: "aprovado" }) })).rejects.toThrow()
    await expect(base.borrador.create({ data: borrador(c.id, { autor_agente: "kioto" }) })).rejects.toThrow()
  })

  it("SenalAgente: tipo", async () => {
    const c = await contacto()
    const valida = { agente: "lisboa", contacto_id: c.id, tipo: "dato_faltante", detalle: "Prueba" }
    await base.senalAgente.create({ data: valida })
    await expect(base.senalAgente.create({ data: { ...valida, tipo: "urgente" } })).rejects.toThrow()
  })

  it("Modulo: periodicidad (y NULL sí pasa)", async () => {
    await base.modulo.create({ data: { clave: `check-${randomUUID().slice(0, 8)}`, nombre: "[POR DEFINIR]", periodicidad: "mensual" } })
    // NULL es «por definir», y un CHECK ignora los NULL.
    await base.modulo.create({ data: { clave: `check-${randomUUID().slice(0, 8)}`, nombre: "[POR DEFINIR]", periodicidad: null } })
    await expect(
      base.modulo.create({ data: { clave: `check-${randomUUID().slice(0, 8)}`, nombre: "x", periodicidad: "trimestral" } }),
    ).rejects.toThrow()
  })

  it("Plan y PlanModulo: estado", async () => {
    const c = await contacto()
    const plan = await base.plan.create({ data: { contacto_id: c.id, estado: "propuesto" } })
    const modulo = await base.modulo.create({ data: { clave: `check-${randomUUID().slice(0, 8)}`, nombre: "[POR DEFINIR]" } })
    await base.planModulo.create({ data: { plan_id: plan.id, modulo_id: modulo.id, estado: "sugerido" } })

    await expect(base.plan.update({ where: { id: plan.id }, data: { estado: "en_curso" } })).rejects.toThrow()
    const otro = await base.modulo.create({ data: { clave: `check-${randomUUID().slice(0, 8)}`, nombre: "[POR DEFINIR]" } })
    await expect(
      base.planModulo.create({ data: { plan_id: plan.id, modulo_id: otro.id, estado: "propuesto" } }),
    ).rejects.toThrow()
  })

  it("ContactoComercial: trato y origen_tipo (y NULL sí pasa)", async () => {
    await contacto({ trato: "tu", origen_tipo: "evento" })
    await contacto({ trato: null, origen_tipo: null })
    await expect(contacto({ trato: "vos" })).rejects.toThrow()
    await expect(contacto({ origen_tipo: "telepatia" })).rejects.toThrow()
  })

  it("EventoComercial: autor_tipo", async () => {
    const c = await contacto()
    const valido = {
      contacto_id: c.id,
      request_id: `check:${randomUUID()}`,
      tipo: "nota",
      nota: "Prueba",
      estado: {},
    }
    await base.eventoComercial.create({ data: { ...valido, autor_tipo: "agente" } })
    await expect(
      base.eventoComercial.create({
        data: { ...valido, request_id: `check:${randomUUID()}`, autor_tipo: "robot" },
      }),
    ).rejects.toThrow()
  })
})

describe("lo que se dejó sin restricción", () => {
  it("TareaSeguimiento.resultado acepta cualquier texto (pendiente de confirmar)", async () => {
    const c = await contacto()
    const t = await base.tareaSeguimiento.create({
      data: tarea(c.id, { resultado: "lo_que_sea_todavia" }),
    })
    expect(t.resultado).toBe("lo_que_sea_todavia")
  })

  it("EventoComercial.tipo sigue libre: no tiene lista cerrada", async () => {
    const c = await contacto()
    const e = await base.eventoComercial.create({
      data: {
        contacto_id: c.id,
        request_id: `check:${randomUUID()}`,
        tipo: "algo_nuevo",
        nota: "Prueba",
        estado: {},
      },
    })
    expect(e.tipo).toBe("algo_nuevo")
  })
})
