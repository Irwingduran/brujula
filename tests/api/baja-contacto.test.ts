// C4 — Atender una solicitud de baja sin romper las llaves Restrict ni
// destruir la constancia de consentimiento, que es justo lo que prueba que la
// solicitud se respetó.
//
// Los datos de estas pruebas son inventados; el nombre se usa como centinela:
// si aparece en alguna tabla después de la baja, la baja no sirvió.
import { afterEach, describe, expect, it, vi } from "vitest"
import { randomUUID } from "node:crypto"
import { base } from "../support/base"

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../support/base")).base }))
import { anonimizarContacto, ensayoDeBaja, MARCA } from "@/lib/agentes/baja"
import { adoptarConsentimientosDelLead, otorgarConsentimiento, tieneConsentimiento } from "@/lib/agentes/consentimiento"

const ORIGEN = "prueba de baja"
const CENTINELA = "Rosa-Centinela-De-Prueba"
const TELEFONO = "8112345678"

async function escenario() {
  const lead = await base.lead.create({
    data: {
      nombre: CENTINELA,
      email: `baja-${randomUUID()}@example.com`,
      industria: "servicios",
      tamano_empresa: "2_5",
      dolores_principales: ["ventas"],
      herramientas_actuales: ["whatsapp"],
      presupuesto: "no_se",
      urgencia: "explorando",
    },
  })
  const contacto = await base.contactoComercial.create({
    data: {
      nombre: CENTINELA,
      negocio: `Panadería de ${CENTINELA}`,
      origen: ORIGEN,
      email: `contacto-${randomUUID()}@example.com`,
      telefono: TELEFONO,
      nombre_contacto: CENTINELA,
      horario_preferido: `mañanas, preguntar por ${CENTINELA}`,
      canal: "whatsapp",
      etapa: "seguimiento",
      siguiente_accion: `Escribirle a ${CENTINELA}`,
      siguiente_tipo: "whatsapp",
      siguiente_fecha: new Date(),
      lead_id: lead.id,
      trato: "tu",
    },
  })

  // Permisos: del contacto y uno suelto del lead (sin contacto).
  await otorgarConsentimiento({ contacto_id: contacto.id, canal: "email", fuente: "wizard" })
  await otorgarConsentimiento({ contacto_id: contacto.id, canal: "whatsapp", fuente: "admin" })
  await base.consentimiento.create({
    data: {
      lead_id: lead.id,
      canal: "whatsapp",
      finalidad: "seguimiento_plan",
      fuente: "wizard",
      otorgado_at: new Date(),
    },
  })

  // Historial con una copia de los datos personales, como lo escribe el panel.
  await base.eventoComercial.create({
    data: {
      contacto_id: contacto.id,
      request_id: `baja-prueba:${randomUUID()}`,
      tipo: "registro",
      nota: `Hablé con ${CENTINELA}, su teléfono es ${TELEFONO}`,
      estado: { nombre: CENTINELA, telefono: TELEFONO, input_hash: "abc" },
    },
  })

  // Tareas, borradores y señales con texto libre.
  await base.tareaSeguimiento.create({
    data: {
      contacto_id: contacto.id,
      tipo: "sin_respuesta",
      vence_at: new Date(),
      motivo: `Recordarle a ${CENTINELA} lo del plan`,
      creada_por: "sistema",
      origen_evento: `baja:${randomUUID()}`,
    },
  })
  await base.borrador.create({
    data: {
      contacto_id: contacto.id,
      canal: "whatsapp",
      texto: `Hola ${CENTINELA}, ¿cómo vas?`,
      motivo: `Día 1 con ${CENTINELA}`,
      autor_agente: "lisboa",
      estado: "pendiente",
    },
  })
  await base.borrador.create({
    data: {
      contacto_id: contacto.id,
      canal: "email",
      asunto: `Tu plan, ${CENTINELA}`,
      texto: `Hola ${CENTINELA}`,
      variante_b: `Qué tal, ${CENTINELA}`,
      texto_final: `Hola ${CENTINELA}, va el plan`,
      nota_rechazo: `Muy formal para ${CENTINELA}`,
      motivo: "Día 3",
      autor_agente: "lisboa",
      estado: "enviado",
      enviado_at: new Date(),
    },
  })
  await base.senalAgente.create({
    data: {
      agente: "lisboa",
      contacto_id: contacto.id,
      tipo: "dato_faltante",
      detalle: `No sé el horario de ${CENTINELA}`,
    },
  })
  // Un plan, para comprobar que Restrict no estorba.
  const plan = await base.plan.create({ data: { contacto_id: contacto.id, lead_id: lead.id } })
  const modulo = await base.modulo.create({
    data: { clave: `baja-${randomUUID().slice(0, 8)}`, nombre: "[POR DEFINIR] Módulo" },
  })
  await base.planModulo.create({ data: { plan_id: plan.id, modulo_id: modulo.id } })

  return { lead, contacto }
}

/** ¿Queda el centinela en alguna de las tablas del contacto? */
async function rastrosDe(contactoId: string, leadId: string) {
  const [contacto, borradores, tareas, senales, eventos, consentimientos] = await Promise.all([
    base.contactoComercial.findUnique({ where: { id: contactoId } }),
    base.borrador.findMany({ where: { contacto_id: contactoId } }),
    base.tareaSeguimiento.findMany({ where: { contacto_id: contactoId } }),
    base.senalAgente.findMany({ where: { contacto_id: contactoId } }),
    base.eventoComercial.findMany({ where: { contacto_id: contactoId } }),
    base.consentimiento.findMany({ where: { OR: [{ contacto_id: contactoId }, { lead_id: leadId }] } }),
  ])
  return {
    contacto,
    borradores,
    tareas,
    senales,
    eventos,
    consentimientos,
    texto: JSON.stringify({ contacto, borradores, tareas, senales, consentimientos }),
    textoConEventos: JSON.stringify({ contacto, borradores, tareas, senales, eventos, consentimientos }),
  }
}

afterEach(async () => {
  const contactos = await base.contactoComercial.findMany({
    where: { origen: ORIGEN },
    select: { id: true },
  })
  const ids = contactos.map((c) => c.id)
  if (ids.length) {
    await base.planModulo.deleteMany({ where: { plan: { contacto_id: { in: ids } } } })
    await base.plan.deleteMany({ where: { contacto_id: { in: ids } } })
    await base.senalAgente.deleteMany({ where: { contacto_id: { in: ids } } })
    await base.borrador.deleteMany({ where: { contacto_id: { in: ids } } })
    await base.tareaSeguimiento.deleteMany({ where: { contacto_id: { in: ids } } })
    await base.consentimiento.deleteMany({ where: { contacto_id: { in: ids } } })
    await base.eventoComercial.deleteMany({ where: { contacto_id: { in: ids } } })
    await base.contactoComercial.deleteMany({ where: { id: { in: ids } } })
  }
  await base.modulo.deleteMany({ where: { clave: { startsWith: "baja-" } } })
})

describe("la baja no deja datos personales", () => {
  it("ni en el contacto, ni en borradores, tareas o señales", async () => {
    const { lead, contacto } = await escenario()
    const antes = await rastrosDe(contacto.id, lead.id)
    expect(antes.texto).toContain(CENTINELA)

    await anonimizarContacto(contacto.id, { solicitadoPor: "folio-2026-001" })

    const despues = await rastrosDe(contacto.id, lead.id)
    expect(despues.texto).not.toContain(CENTINELA)
    expect(despues.texto).not.toContain(TELEFONO)

    expect(despues.contacto).toMatchObject({
      nombre: MARCA,
      negocio: MARCA,
      email: null,
      telefono: null,
      nombre_contacto: null,
      horario_preferido: null,
      siguiente_accion: null,
      siguiente_tipo: null,
      siguiente_fecha: null,
      canal: "sin_canal",
      etapa: "declinado",
    })
  })

  it("los permisos quedan revocados y la constancia se conserva", async () => {
    const { lead, contacto } = await escenario()
    const cuantos = await base.consentimiento.count({
      where: { OR: [{ contacto_id: contacto.id }, { lead_id: lead.id }] },
    })

    await anonimizarContacto(contacto.id, { solicitadoPor: "folio-2026-001" })

    expect(await tieneConsentimiento(contacto.id, "email")).toBe(false)
    expect(await tieneConsentimiento(contacto.id, "whatsapp")).toBe(false)
    // No se borró ninguna: hay más filas que antes (las constancias de baja).
    const ahora = await base.consentimiento.count({
      where: { OR: [{ contacto_id: contacto.id }, { lead_id: lead.id }] },
    })
    expect(ahora).toBeGreaterThanOrEqual(cuantos)
    const vigentes = await base.consentimiento.count({
      where: { OR: [{ contacto_id: contacto.id }, { lead_id: lead.id }], revocado_at: null },
    })
    expect(vigentes).toBe(0)
  })

  it("una adopción posterior no revive el permiso", async () => {
    const { lead, contacto } = await escenario()
    await anonimizarContacto(contacto.id, { solicitadoPor: "folio-2026-001" })
    await base.$transaction(async (tx) => adoptarConsentimientosDelLead(tx, lead.id, contacto.id))
    expect(await tieneConsentimiento(contacto.id, "whatsapp")).toBe(false)
    expect(await tieneConsentimiento(contacto.id, "email")).toBe(false)
  })

  it("deja la constancia de la baja, con quién la solicitó y sin datos", async () => {
    const { contacto } = await escenario()
    await anonimizarContacto(contacto.id, { solicitadoPor: "folio-2026-001" })
    const evento = await base.eventoComercial.findUniqueOrThrow({
      where: { request_id: `baja:${contacto.id}` },
    })
    expect(evento.tipo).toBe("baja")
    expect(evento.autor_tipo).toBe("sistema")
    expect(evento.nota).toContain("folio-2026-001")
    expect(evento.nota).not.toContain(CENTINELA)
  })
})

describe("qué cambia de estado y qué no", () => {
  it("los borradores vivos se descartan; los enviados conservan su estado", async () => {
    const { contacto } = await escenario()
    await anonimizarContacto(contacto.id, { solicitadoPor: "folio-2026-001" })
    const borradores = await base.borrador.findMany({ where: { contacto_id: contacto.id } })
    const estados = borradores.map((b) => b.estado).sort()
    expect(estados).toEqual(["descartado", "enviado"])
    // Pero el texto del enviado también quedó neutralizado.
    for (const b of borradores) {
      expect(b.texto).toBe(MARCA)
      expect(b.asunto).toBeNull()
      expect(b.variante_b).toBeNull()
      expect(b.texto_final).toBeNull()
      expect(b.nota_rechazo).toBeNull()
    }
  })

  it("las tareas abiertas se cancelan y las señales quedan atendidas", async () => {
    const { contacto } = await escenario()
    await anonimizarContacto(contacto.id, { solicitadoPor: "folio-2026-001" })
    const tareas = await base.tareaSeguimiento.findMany({ where: { contacto_id: contacto.id } })
    expect(tareas.every((t) => t.estado === "cancelada" && t.motivo === MARCA)).toBe(true)
    const senales = await base.senalAgente.findMany({ where: { contacto_id: contacto.id } })
    expect(senales.every((s) => s.detalle === MARCA && s.atendida_por === "sistema:baja")).toBe(true)
  })

  it("un Plan no hace fallar la baja: no se borra nada", async () => {
    const { contacto } = await escenario()
    await anonimizarContacto(contacto.id, { solicitadoPor: "folio-2026-001" })
    expect(await base.plan.count({ where: { contacto_id: contacto.id } })).toBe(1)
  })
})

describe("el historial anterior", () => {
  it("por defecto NO se toca, y ahí siguen los datos", async () => {
    const { lead, contacto } = await escenario()
    await anonimizarContacto(contacto.id, { solicitadoPor: "folio-2026-001" })
    const despues = await rastrosDe(contacto.id, lead.id)
    // Esto es la decisión abierta del dueño, no un descuido.
    expect(despues.textoConEventos).toContain(CENTINELA)
  })

  it("con neutralizarEventos no queda nada, ni en la nota ni en el estado", async () => {
    const { lead, contacto } = await escenario()
    await anonimizarContacto(contacto.id, {
      solicitadoPor: "folio-2026-001",
      neutralizarEventos: true,
    })
    const despues = await rastrosDe(contacto.id, lead.id)
    expect(despues.textoConEventos).not.toContain(CENTINELA)
    expect(despues.textoConEventos).not.toContain(TELEFONO)
  })
})

describe("es seguro repetirla", () => {
  it("la segunda vez no hace nada", async () => {
    const { contacto } = await escenario()
    await anonimizarContacto(contacto.id, { solicitadoPor: "folio-2026-001" })
    const filas = await base.eventoComercial.count({ where: { contacto_id: contacto.id } })

    const segunda = await anonimizarContacto(contacto.id, { solicitadoPor: "folio-2026-001" })
    expect(segunda.yaAnonimizado).toBe(true)
    expect(await base.eventoComercial.count({ where: { contacto_id: contacto.id } })).toBe(filas)
  })

  it("dos llamadas simultáneas dejan una sola constancia", async () => {
    const { contacto } = await escenario()
    const resultados = await Promise.allSettled([
      anonimizarContacto(contacto.id, { solicitadoPor: "folio-2026-001" }),
      anonimizarContacto(contacto.id, { solicitadoPor: "folio-2026-001" }),
    ])
    // Una puede fallar por el conflicto de serialización; lo que importa es
    // que no queden dos constancias.
    expect(resultados.some((r) => r.status === "fulfilled")).toBe(true)
    expect(
      await base.eventoComercial.count({ where: { request_id: `baja:${contacto.id}` } }),
    ).toBe(1)
  })
})

describe("guardas", () => {
  it("sin quién la solicitó no se aplica", async () => {
    const { contacto } = await escenario()
    await expect(anonimizarContacto(contacto.id, { solicitadoPor: "  " })).rejects.toThrow(
      /solicitó/,
    )
    const sigue = await base.contactoComercial.findUniqueOrThrow({ where: { id: contacto.id } })
    expect(sigue.nombre).toBe(CENTINELA)
  })

  it("con un contacto que no existe, error claro y sin escribir", async () => {
    await expect(
      anonimizarContacto("no-existe", { solicitadoPor: "folio-2026-001" }),
    ).rejects.toThrow(/No existe el contacto/)
  })

  it("el ensayo cuenta pero no escribe", async () => {
    const { contacto } = await escenario()
    const resumen = await ensayoDeBaja(contacto.id)
    expect(resumen).toMatchObject({ yaAnonimizado: false, contacto: 1, borradores: 2, tareas: 1, senales: 1 })
    expect(resumen.consentimientosRevocados).toBe(2)
    expect(resumen.consentimientosDelLeadRevocados).toBe(1)

    const sigue = await base.contactoComercial.findUniqueOrThrow({ where: { id: contacto.id } })
    expect(sigue.nombre).toBe(CENTINELA)
    expect(await base.eventoComercial.count({ where: { request_id: `baja:${contacto.id}` } })).toBe(0)
  })
})

// Punto 2 de la revisión: el historial se puede neutralizar DESPUÉS, cuando la
// baja ya se aplicó sin esa opción. Si no, la única salida sería no haberlo
// decidido nunca.
describe("neutralizar el historial como segundo paso", () => {
  it("sobre un contacto ya anonimizado, limpia los eventos anteriores", async () => {
    const { lead, contacto } = await escenario()
    await anonimizarContacto(contacto.id, { solicitadoPor: "folio-2026-001" })
    // Primera corrida sin la opción: los datos siguen en el historial.
    expect((await rastrosDe(contacto.id, lead.id)).textoConEventos).toContain(CENTINELA)

    const segunda = await anonimizarContacto(contacto.id, {
      solicitadoPor: "folio-2026-001",
      neutralizarEventos: true,
    })
    expect(segunda.yaAnonimizado).toBe(true)
    expect(segunda.eventosNeutralizados).toBeGreaterThan(0)

    const despues = await rastrosDe(contacto.id, lead.id)
    expect(despues.textoConEventos).not.toContain(CENTINELA)
    expect(despues.textoConEventos).not.toContain(TELEFONO)
  })

  it("no toca la constancia de la baja: es la prueba de que se atendió", async () => {
    const { contacto } = await escenario()
    await anonimizarContacto(contacto.id, { solicitadoPor: "folio-2026-001" })
    await anonimizarContacto(contacto.id, { solicitadoPor: "folio-2026-001", neutralizarEventos: true })

    const constancia = await base.eventoComercial.findUniqueOrThrow({
      where: { request_id: `baja:${contacto.id}` },
    })
    expect(constancia.nota).toContain("folio-2026-001")
    expect(constancia.nota).not.toBe(MARCA)

    // Y deja su propia constancia del segundo paso.
    const delHistorial = await base.eventoComercial.findUniqueOrThrow({
      where: { request_id: `baja-eventos:${contacto.id}` },
    })
    expect(delHistorial.autor_tipo).toBe("sistema")
    expect(delHistorial.nota).toContain("folio-2026-001")
  })

  it("es idempotente: la tercera vez ya no hace nada", async () => {
    const { contacto } = await escenario()
    await anonimizarContacto(contacto.id, { solicitadoPor: "folio-2026-001" })
    await anonimizarContacto(contacto.id, { solicitadoPor: "folio-2026-001", neutralizarEventos: true })
    const eventos = await base.eventoComercial.count({ where: { contacto_id: contacto.id } })

    const tercera = await anonimizarContacto(contacto.id, {
      solicitadoPor: "folio-2026-001",
      neutralizarEventos: true,
    })
    expect(tercera.eventosNeutralizados).toBe(0)
    expect(await base.eventoComercial.count({ where: { contacto_id: contacto.id } })).toBe(eventos)
  })

  it("si la baja ya se hizo CON la opción, no hay segundo paso", async () => {
    const { contacto } = await escenario()
    await anonimizarContacto(contacto.id, { solicitadoPor: "folio-2026-001", neutralizarEventos: true })
    const otra = await anonimizarContacto(contacto.id, {
      solicitadoPor: "folio-2026-001",
      neutralizarEventos: true,
    })
    expect(otra.eventosNeutralizados).toBe(0)
    expect(
      await base.eventoComercial.count({ where: { request_id: `baja-eventos:${contacto.id}` } }),
    ).toBe(0)
  })

  it("el ensayo avisa de los eventos que quedan por limpiar, sin escribir", async () => {
    const { lead, contacto } = await escenario()
    await anonimizarContacto(contacto.id, { solicitadoPor: "folio-2026-001" })

    const sinOpcion = await ensayoDeBaja(contacto.id)
    expect(sinOpcion).toMatchObject({ yaAnonimizado: true, eventosNeutralizados: 0 })

    const conOpcion = await ensayoDeBaja(contacto.id, { neutralizarEventos: true })
    expect(conOpcion.eventosNeutralizados).toBeGreaterThan(0)
    // Y no escribió: los datos siguen ahí.
    expect((await rastrosDe(contacto.id, lead.id)).textoConEventos).toContain(CENTINELA)
  })
})
