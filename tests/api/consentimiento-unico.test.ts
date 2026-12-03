// C2 — otorgarConsentimiento buscaba y después insertaba, sin índice que lo
// respalde: dos solicitudes simultáneas (un reintento del wizard) podían
// guardar dos permisos vigentes iguales. Y sin contacto ni lead, el filtro
// quedaba en `{ lead_id: undefined }`, que Prisma descarta, así que devolvía
// el permiso de CUALQUIER otro lead.
import { afterEach, describe, expect, it, vi } from "vitest"
import { randomUUID } from "node:crypto"
import { base } from "../support/base"

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../support/base")).base }))
import { otorgarConsentimiento, revocarConsentimiento, tieneConsentimiento } from "@/lib/agentes/consentimiento"

async function contacto() {
  return base.contactoComercial.create({
    data: {
      nombre: `Rosa de prueba ${randomUUID().slice(0, 8)}`,
      negocio: "Panadería de prueba",
      origen: "prueba de unicidad",
      etapa: "contacto_inicial",
      siguiente_accion: "Revisar",
      siguiente_tipo: "interna",
      siguiente_fecha: new Date(),
    },
  })
}

afterEach(async () => {
  // Primero los permisos y luego los contactos: la llave foránea es Restrict,
  // así que un contacto con permisos no se puede borrar (es justo el problema
  // que resuelve C4). Se borran TODOS los del contacto, no solo los que
  // llevan la marca: `revocarConsentimiento` escribe su propia evidencia.
  const contactos = await base.contactoComercial.findMany({
    where: { origen: "prueba de unicidad" },
    select: { id: true },
  })
  const ids = contactos.map((c) => c.id)
  if (ids.length) {
    await base.consentimiento.deleteMany({ where: { contacto_id: { in: ids } } })
    await base.eventoComercial.deleteMany({ where: { contacto_id: { in: ids } } })
    await base.contactoComercial.deleteMany({ where: { id: { in: ids } } })
  }
  await base.consentimiento.deleteMany({ where: { evidencia: { contains: "prueba de unicidad" } } })
})

describe("otorgar es idempotente, incluso con concurrencia", () => {
  it("veinte llamadas a la vez dejan una sola fila vigente", async () => {
    const c = await contacto()
    const resultados = await Promise.all(
      Array.from({ length: 20 }, () =>
        otorgarConsentimiento({
          contacto_id: c.id,
          canal: "email",
          fuente: "wizard",
          evidencia: "prueba de unicidad",
        }),
      ),
    )

    const vigentes = await base.consentimiento.count({
      where: { contacto_id: c.id, canal: "email", finalidad: "seguimiento_plan", fuente: "wizard", revocado_at: null },
    })
    expect(vigentes).toBe(1)
    // Y todas devolvieron la misma.
    const ids = new Set(resultados.map((r) => r.id))
    expect(ids.size).toBe(1)
  })

  it("mismo permiso en otro canal, o de otra fuente, sí son dos filas", async () => {
    const c = await contacto()
    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "wizard", evidencia: "prueba de unicidad" })
    await otorgarConsentimiento({ contacto_id: c.id, canal: "whatsapp", fuente: "wizard", evidencia: "prueba de unicidad" })
    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "admin", evidencia: "prueba de unicidad" })
    expect(await base.consentimiento.count({ where: { contacto_id: c.id, revocado_at: null } })).toBe(3)
  })

  it("una baja y un permiso nuevo coexisten: la revocada no estorba al índice", async () => {
    const c = await contacto()
    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "wizard", evidencia: "prueba de unicidad" })
    await revocarConsentimiento(c.id, "email")
    expect(await tieneConsentimiento(c.id, "email")).toBe(false)

    // La baja deja dos filas revocadas (la original y la constancia).
    await otorgarConsentimiento({
      contacto_id: c.id,
      canal: "email",
      fuente: "wizard",
      otorgado_at: new Date(Date.now() + 1000),
      evidencia: "prueba de unicidad",
    })
    expect(await tieneConsentimiento(c.id, "email")).toBe(true)
    expect(await base.consentimiento.count({ where: { contacto_id: c.id, canal: "email" } })).toBe(3)
  })

  it("revocar dos veces no choca con el índice", async () => {
    const c = await contacto()
    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "wizard", evidencia: "prueba de unicidad" })
    expect(await revocarConsentimiento(c.id, "email")).toBe(1)
    // La segunda no tiene nada vigente que dar de baja.
    expect(await revocarConsentimiento(c.id, "email")).toBe(0)
  })
})

describe("sin dueño no hay permiso", () => {
  it("sin contacto_id ni lead_id lanza, en vez de devolver el de otro", async () => {
    const otroLead = randomUUID()
    await base.consentimiento.create({
      data: {
        lead_id: otroLead,
        canal: "email",
        finalidad: "seguimiento_plan",
        fuente: "wizard",
        otorgado_at: new Date(),
        evidencia: "prueba de unicidad",
      },
    })
    await expect(otorgarConsentimiento({ canal: "email", fuente: "wizard" })).rejects.toThrow(
      /contacto_id o lead_id/,
    )
  })
})

describe("el índice parcial frena los duplicados en la base", () => {
  it("insertar a mano un duplicado vigente falla", async () => {
    const c = await contacto()
    const datos = {
      contacto_id: c.id,
      canal: "email",
      finalidad: "seguimiento_plan",
      fuente: "wizard",
      otorgado_at: new Date(),
      evidencia: "prueba de unicidad",
    }
    await base.consentimiento.create({ data: datos })
    await expect(base.consentimiento.create({ data: datos })).rejects.toThrow()
  })

  it("y también por lead, cuando no hay contacto", async () => {
    const leadId = randomUUID()
    const datos = {
      lead_id: leadId,
      canal: "whatsapp",
      finalidad: "seguimiento_plan",
      fuente: "wizard",
      otorgado_at: new Date(),
      evidencia: "prueba de unicidad",
    }
    await base.consentimiento.create({ data: datos })
    await expect(base.consentimiento.create({ data: datos })).rejects.toThrow()
  })

  it("dos filas revocadas iguales sí se permiten: son constancia", async () => {
    const c = await contacto()
    const datos = {
      contacto_id: c.id,
      canal: "email",
      finalidad: "seguimiento_plan",
      fuente: "baja_admin",
      otorgado_at: new Date(),
      revocado_at: new Date(),
      evidencia: "prueba de unicidad",
    }
    await base.consentimiento.create({ data: datos })
    await base.consentimiento.create({ data: datos })
    expect(await base.consentimiento.count({ where: { contacto_id: c.id, revocado_at: { not: null } } })).toBe(2)
  })
})
