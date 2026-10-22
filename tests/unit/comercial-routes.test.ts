import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextResponse } from "next/server"
const mocks = vi.hoisted(() => ({
  denied: vi.fn(), notification: vi.fn(),
  lead: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  contactoComercial: { findUnique: vi.fn(), updateMany: vi.fn() },
  eventoComercial: { create: vi.fn() },
}))
vi.mock("@/lib/prisma", () => ({ prisma: { ...mocks, $transaction: (fn: (tx: typeof mocks) => unknown) => fn(mocks) } }))
vi.mock("@/lib/auth/require-admin", () => ({ requireAdmin: mocks.denied }))
vi.mock("@/lib/email", () => ({ sendSolicitudLlamadaNotification: mocks.notification }))
vi.mock("@/lib/rate-limit", () => ({ limitLeadLlamada: vi.fn(async () => ({ success: true })) }))
import { POST as solicitar } from "@/app/api/leads/[id]/solicitar-llamada/route"
import { GET as listado, POST as crear } from "@/app/api/admin/contactos/route"
import { GET as detalle, PATCH as cambiar } from "@/app/api/admin/contactos/[id]/route"
import { GET as referencias } from "@/app/api/admin/contactos/referencias/route"
const ctx = { params: Promise.resolve({ id: "l" }) }
const req = () => new Request("http://localhost/api", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ via: "calendario" }) })
beforeEach(() => {
  vi.resetAllMocks()
  mocks.lead.findUnique.mockResolvedValue({ id: "l", nombre: "Ana", email: "qa@example.com", industria: "otra", score: null })
  mocks.contactoComercial.updateMany.mockResolvedValue({ count: 1 })
  mocks.notification.mockResolvedValue(undefined)
})
describe("rutas comerciales con proveedores simulados", () => {
  it("protege las cinco operaciones de datos comerciales", async () => {
    mocks.denied.mockResolvedValue(NextResponse.json({ error: "No autorizado" }, { status: 401 }))
    for (const response of [await listado(), await crear(req()), await detalle(req(), ctx), await cambiar(req(), ctx), await referencias(req())]) expect(response.status).toBe(401)
    expect(mocks.contactoComercial.findUnique).not.toHaveBeenCalled()
  })
  it("abrir calendario sólo registra solicitud y revisión interna; no reserva", async () => {
    mocks.contactoComercial.findUnique.mockResolvedValue({ id: "c", version: 1, etapa: "seguimiento" })
    const r = await solicitar(req(), ctx)
    expect(r.status).toBe(200)
    expect((await r.json()).confirmada).toBe(false)
    const data = mocks.lead.update.mock.calls[0][0].data
    expect(data.llamada_solicitada_at).toBeInstanceOf(Date)
    expect(data).not.toHaveProperty("llamada_agendada_at")
    expect(data).not.toHaveProperty("llamada_confirmada_at")
    expect(mocks.contactoComercial.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "c", version: 1 }, data: expect.objectContaining({ etapa: "intervencion_humana", siguiente_tipo: "interna" }) }))
    expect(mocks.eventoComercial.create).toHaveBeenCalledTimes(1)
  })
  it.each(["cerrado", "declinado", "pausado", "videollamada_confirmada", "propuesta", "contrato"])("una apertura no altera la siguiente acción de %s", async etapa => {
    mocks.contactoComercial.findUnique.mockResolvedValue({ id: "c", version: 1, etapa })
    expect((await solicitar(req(), ctx)).status).toBe(200)
    expect(mocks.contactoComercial.updateMany.mock.calls[0][0].data).toEqual({ version: { increment: 1 } })
    expect(mocks.eventoComercial.create).toHaveBeenCalledTimes(1)
  })
})
