// C1 — El wizard guarda el permiso ANTES de que exista el contacto y promueve
// la sesión después, así que el permiso quedaba huérfano: `tieneConsentimiento`
// busca por contacto y respondía que no, para un lead que sí aceptó. Falla del
// lado seguro, pero Lisboa lo trataría como «sin permiso».
//
// Son tres los caminos que ligan un contacto con su lead, y los tres tienen
// que adoptar.
import { afterEach, describe, expect, it, vi } from "vitest"
import { randomUUID } from "node:crypto"
import { base } from "../support/base"

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../support/base")).base }))
import {
  adoptarConsentimientosDelLead,
  otorgarConsentimiento,
  revocarConsentimiento,
  tieneConsentimiento,
} from "@/lib/agentes/consentimiento"
import { asegurarContactoDeLead, vincularPromocion } from "@/lib/comercial/events"
import { guardarContacto } from "@/lib/comercial/store"
import type { ContactoInput } from "@/lib/comercial/contracts"

async function lead() {
  return base.lead.create({
    data: {
      nombre: "Rosa de prueba",
      email: `adopcion-${randomUUID()}@example.com`,
      industria: "servicios",
      tamano_empresa: "2_5",
      dolores_principales: ["ventas"],
      herramientas_actuales: ["whatsapp"],
      presupuesto: "no_se",
      urgencia: "explorando",
      nombre_negocio: "Panadería de prueba",
      diagnostico_v2: { listo: true },
    },
  })
}

async function contacto(extra: Record<string, unknown> = {}) {
  return base.contactoComercial.create({
    data: {
      nombre: "Rosa de prueba",
      negocio: "Panadería de prueba",
      origen: "prueba",
      etapa: "diagnostico_completo",
      siguiente_accion: "Revisar",
      siguiente_tipo: "interna",
      siguiente_fecha: new Date(),
      ...extra,
    },
  })
}

async function sesionDeWizard() {
  // `id` y `purge_at` los fija quien la crea (no tienen default).
  return base.wizardSession.create({
    data: {
      id: randomUUID(),
      paso_actual: 2,
      purge_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  })
}

/** El permiso tal como lo guarda el wizard: solo con lead_id. */
const permisoDelWizard = (leadId: string, canal: "email" | "whatsapp" = "email") =>
  otorgarConsentimiento({ lead_id: leadId, canal, fuente: "wizard" })

afterEach(async () => {
  await base.consentimiento.deleteMany({ where: { evidencia: { contains: "prueba de adopción" } } })
})

describe("vincularPromocion adopta al promover la sesión", () => {
  it("el permiso del wizard queda vigente en cuanto se liga el contacto", async () => {
    const l = await lead()
    const s = await sesionDeWizard()
    const c = await contacto({ wizard_session_id: s.id })
    await permisoDelWizard(l.id)

    // Antes de ligar: el permiso existe, pero no para el contacto.
    expect(await tieneConsentimiento(c.id, "email")).toBe(false)

    await base.$transaction(async (tx) => vincularPromocion(tx, s.id, l.id))
    expect(await tieneConsentimiento(c.id, "email")).toBe(true)
  })

  it("si el contacto ya traía ese mismo lead, adopta igual (idempotente)", async () => {
    const l = await lead()
    const s = await sesionDeWizard()
    const c = await contacto({ wizard_session_id: s.id, lead_id: l.id })
    await permisoDelWizard(l.id)

    await base.$transaction(async (tx) => vincularPromocion(tx, s.id, l.id))
    expect(await tieneConsentimiento(c.id, "email")).toBe(true)

    // Dos veces no cambia nada.
    await base.$transaction(async (tx) => vincularPromocion(tx, s.id, l.id))
    expect(await base.consentimiento.count({ where: { contacto_id: c.id } })).toBe(1)
  })
})

describe("asegurarContactoDeLead adopta en los dos caminos", () => {
  it("cuando crea el contacto", async () => {
    const l = await lead()
    await permisoDelWizard(l.id)
    const c = await asegurarContactoDeLead(l.id)
    expect(await tieneConsentimiento(c!.id, "email")).toBe(true)
  })

  it("y cuando el contacto YA existía (antes se salía sin adoptar)", async () => {
    const l = await lead()
    const c = await contacto({ lead_id: l.id })
    await permisoDelWizard(l.id)
    expect(await tieneConsentimiento(c.id, "email")).toBe(false)

    const devuelto = await asegurarContactoDeLead(l.id)
    expect(devuelto?.id).toBe(c.id)
    expect(await tieneConsentimiento(c.id, "email")).toBe(true)

    // Dos llamadas seguidas: mismo contacto, sin eventos ni filas nuevas.
    await asegurarContactoDeLead(l.id)
    expect(await base.contactoComercial.count({ where: { lead_id: l.id } })).toBe(1)
    expect(await base.consentimiento.count({ where: { contacto_id: c.id } })).toBe(1)
  })
})

describe("guardarContacto adopta al vincular un diagnóstico", () => {
  it("el permiso huérfano del lead pasa al contacto", async () => {
    const l = await lead()
    await permisoDelWizard(l.id)

    // Nombre único: el aviso de posible duplicado del panel se dispararía con
    // los contactos que crearon las otras pruebas.
    const input: ContactoInput = {
      nombre: `Rosa de prueba ${randomUUID().slice(0, 8)}`,
      negocio: "Panadería de prueba",
      origen: "prueba de adopción",
      email: null,
      telefono: null,
      canal: "sin_canal",
      etapa: "diagnostico_completo",
      siguiente_accion: "Revisar el diagnóstico",
      siguiente_tipo: "interna",
      siguiente_fecha: new Date().toISOString(),
      llamada_confirmada_at: null,
      lead_id: l.id,
      wizard_session_id: null,
      nota: "Vinculado desde el panel",
      tipo: "registro",
      request_id: randomUUID(),
      version: 0,
    }
    const guardado = await guardarContacto(input)
    expect(await tieneConsentimiento(guardado.id, "email")).toBe(true)
  })
})

describe("adoptar fusiona en vez de pisar", () => {
  it("si el contacto ya tiene el permiso equivalente, el del lead se queda sin contacto", async () => {
    const l = await lead()
    const c = await contacto({ lead_id: l.id })
    // El mismo canal, finalidad y fuente, uno por contacto y otro por lead.
    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "wizard" })
    await permisoDelWizard(l.id)

    const r = await base.$transaction(async (tx) => adoptarConsentimientosDelLead(tx, l.id, c.id))
    expect(r.adoptadas).toBe(0)
    expect(r.noReasignadas).toBe(1)

    // Una sola fila vigente para esa llave, y la del lead sigue existiendo.
    const vigentesDelContacto = await base.consentimiento.count({
      where: { contacto_id: c.id, canal: "email", finalidad: "seguimiento_plan", fuente: "wizard", revocado_at: null },
    })
    expect(vigentesDelContacto).toBe(1)
    expect(await base.consentimiento.count({ where: { lead_id: l.id, contacto_id: null } })).toBe(1)
    expect(await tieneConsentimiento(c.id, "email")).toBe(true)
  })

  it("las filas revocadas del lead sí se adoptan y no reviven el permiso", async () => {
    const l = await lead()
    const c = await contacto({ lead_id: l.id })
    await base.consentimiento.create({
      data: {
        lead_id: l.id,
        canal: "whatsapp",
        finalidad: "seguimiento_plan",
        fuente: "wizard",
        otorgado_at: new Date(Date.now() - 60_000),
        revocado_at: new Date(Date.now() - 30_000),
        evidencia: "prueba de adopción",
      },
    })

    const r = await base.$transaction(async (tx) => adoptarConsentimientosDelLead(tx, l.id, c.id))
    expect(r.adoptadas).toBe(1)
    // Es constancia, no permiso: sigue en false.
    expect(await tieneConsentimiento(c.id, "whatsapp")).toBe(false)
  })

  it("una fuente distinta no es equivalente: esa sí se adopta", async () => {
    const l = await lead()
    const c = await contacto({ lead_id: l.id })
    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "admin" })
    await permisoDelWizard(l.id)

    const r = await base.$transaction(async (tx) => adoptarConsentimientosDelLead(tx, l.id, c.id))
    expect(r.adoptadas).toBe(1)
    expect(await base.consentimiento.count({ where: { contacto_id: c.id, revocado_at: null } })).toBe(2)
  })

  it("sin nada que adoptar no hace nada", async () => {
    const l = await lead()
    const c = await contacto({ lead_id: l.id })
    const r = await base.$transaction(async (tx) => adoptarConsentimientosDelLead(tx, l.id, c.id))
    expect(r).toEqual({ adoptadas: 0, noReasignadas: 0 })
  })
})

// La baja tiene que aguantar una adopción posterior. Antes no: la fila del
// lead que la fusión dejaba vigente sobrevivía a la revocación, la siguiente
// adopción la ligaba al contacto como permiso vigente, y de ahí en adelante
// `otorgarConsentimiento` devolvía esa fila vieja en vez de crear el permiso
// nuevo. Resultado: la baja se deshacía sola y re-consentir ya no servía.
describe("una baja no se deshace por una adopción posterior", () => {
  async function conFusion() {
    const l = await lead()
    const c = await contacto({ lead_id: l.id })
    // El contacto ya tiene el permiso, así que la fila del lead se fusiona
    // (queda vigente y sin contacto).
    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "wizard" })
    await permisoDelWizard(l.id)
    await base.$transaction(async (tx) => adoptarConsentimientosDelLead(tx, l.id, c.id))

    const colgando = await base.consentimiento.findFirst({
      where: { lead_id: l.id, contacto_id: null, revocado_at: null },
    })
    expect(colgando, "la fusión debe dejar la fila del lead vigente y sin contacto").not.toBeNull()
    return { l, c }
  }

  it("revocar también cierra la fila que quedó colgando del lead", async () => {
    const { l, c } = await conFusion()
    await revocarConsentimiento(c.id, "email")

    expect(
      await base.consentimiento.count({ where: { lead_id: l.id, contacto_id: null, revocado_at: null } }),
    ).toBe(0)
    expect(await tieneConsentimiento(c.id, "email")).toBe(false)
  })

  it("y volver a ligar por los tres caminos no lo revive", async () => {
    const { l, c } = await conFusion()
    await revocarConsentimiento(c.id, "email")

    const s = await sesionDeWizard()
    await base.contactoComercial.update({ where: { id: c.id }, data: { wizard_session_id: s.id } })

    await base.$transaction(async (tx) => vincularPromocion(tx, s.id, l.id))
    await asegurarContactoDeLead(l.id)
    await base.$transaction(async (tx) => adoptarConsentimientosDelLead(tx, l.id, c.id))

    expect(await base.consentimiento.count({ where: { contacto_id: c.id, revocado_at: null } })).toBe(0)
    expect(await tieneConsentimiento(c.id, "email")).toBe(false)
  })

  it("una fila del lead anterior a la baja se adopta REVOCADA, no vigente", async () => {
    const { l, c } = await conFusion()
    await revocarConsentimiento(c.id, "email")
    await base.$transaction(async (tx) => adoptarConsentimientosDelLead(tx, l.id, c.id))

    // Se adoptó (ya es del contacto) pero con su revocado_at puesto.
    const adoptada = await base.consentimiento.findFirst({
      where: { contacto_id: c.id, canal: "email", fuente: "wizard" },
      orderBy: { otorgado_at: "asc" },
    })
    expect(adoptada?.revocado_at).not.toBeNull()
  })

  it("después de la baja, re-consentir SÍ funciona", async () => {
    const { l, c } = await conFusion()
    await revocarConsentimiento(c.id, "email")
    await base.$transaction(async (tx) => adoptarConsentimientosDelLead(tx, l.id, c.id))

    await otorgarConsentimiento({
      contacto_id: c.id,
      canal: "email",
      fuente: "wizard",
      otorgado_at: new Date(Date.now() + 1000),
      evidencia: "prueba de adopción",
    })
    expect(await tieneConsentimiento(c.id, "email")).toBe(true)
  })

  it("un permiso del lead POSTERIOR a la baja sí se adopta vigente", async () => {
    const { l, c } = await conFusion()
    await revocarConsentimiento(c.id, "email")

    // El cliente volvió a aceptar por el wizard, después de la baja.
    await base.consentimiento.create({
      data: {
        lead_id: l.id,
        canal: "email",
        finalidad: "seguimiento_plan",
        fuente: "wizard",
        otorgado_at: new Date(Date.now() + 60_000),
        evidencia: "prueba de adopción",
      },
    })
    await base.$transaction(async (tx) => adoptarConsentimientosDelLead(tx, l.id, c.id))
    expect(await tieneConsentimiento(c.id, "email")).toBe(true)
  })
})
