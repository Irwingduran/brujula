import { beforeEach, describe, expect, it, vi } from "vitest"
import { createHash, randomUUID } from "node:crypto"
import { ContactoSchema } from "@/lib/comercial/contracts"

const tx = vi.hoisted(() => ({
  eventoComercial: { findUnique: vi.fn(), create: vi.fn() },
  contactoComercial: { findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  wizardSession: { findUnique: vi.fn() },
  lead: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  // Desde C1, ligar un contacto con su lead adopta los permisos que el wizard
  // guardó solo con lead_id (lib/agentes/consentimiento.ts).
  consentimiento: { count: vi.fn() },
  // Desde el PR6, el hito del diagnóstico deja su aviso en la bandeja de
  // salida dentro de la misma transacción (lib/agentes/eventos-dominio.ts).
  eventoDominio: { findUnique: vi.fn(), create: vi.fn() },
  $executeRaw: vi.fn(),
}))
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: (fn: (client: typeof tx) => unknown) => fn(tx) } }))
import { guardarContacto } from "@/lib/comercial/store"
import { registrarDiagnostico } from "@/lib/comercial/events"
const input = () => ContactoSchema.parse({ nombre: "Ana", negocio: "Negocio", origen: "Evento", email: null, telefono: null, canal: "sin_canal", etapa: "contacto_inicial", siguiente_accion: "Revisar notas", siguiente_tipo: "interna", siguiente_fecha: "2026-11-01T16:00:00.000Z", llamada_confirmada_at: null, lead_id: null, wizard_session_id: null, nota: "Primer encuentro", tipo: "registro", request_id: randomUUID(), version: 0 })
beforeEach(() => {
  vi.resetAllMocks()
  tx.contactoComercial.create.mockResolvedValue({ id: "c" })
  tx.contactoComercial.findUniqueOrThrow.mockResolvedValue({ id: "c" })
  tx.contactoComercial.updateMany.mockResolvedValue({ count: 1 })
  tx.consentimiento.count.mockResolvedValue(0)
  tx.$executeRaw.mockResolvedValue(0)
})
describe("guardado transaccional y reintentos (repositorio simulado)", () => {
  it("crea persona e historial juntos sin fabricar un lead", async () => {
    const datos = input()
    await guardarContacto(datos)
    expect(tx.contactoComercial.create).toHaveBeenCalledWith({ data: expect.objectContaining({ email: null, lead_id: null, siguiente_fecha: new Date(datos.siguiente_fecha!) }) })
    expect(tx.eventoComercial.create).toHaveBeenCalledWith({ data: expect.objectContaining({ contacto_id: "c", tipo: "registro", nota: datos.nota, estado: expect.objectContaining({ siguiente_accion: datos.siguiente_accion }) }) })
    expect(tx.lead.update).not.toHaveBeenCalled()
  })
  it("reintenta la misma solicitud sin duplicar escrituras", async () => {
    const datos = input()
    tx.eventoComercial.findUnique.mockResolvedValue({ contacto_id: "c", estado: { input_hash: createHash("sha256").update(JSON.stringify(datos)).digest("hex") } })
    await guardarContacto(datos)
    expect(tx.contactoComercial.create).not.toHaveBeenCalled()
    expect(tx.eventoComercial.create).not.toHaveBeenCalled()
  })
  it("rechaza reutilizar la clave con otros datos", async () => {
    tx.eventoComercial.findUnique.mockResolvedValue({ contacto_id: "c", estado: { input_hash: "otro" } })
    await expect(guardarContacto(input())).rejects.toThrow("otros datos")
    expect(tx.eventoComercial.create).not.toHaveBeenCalled()
  })
  it("evita sobrescribir una versión posterior", async () => {
    tx.contactoComercial.findUnique.mockResolvedValue({ id: "c", version: 1 })
    await expect(guardarContacto(input(), "c")).rejects.toThrow("Otro cambio")
    expect(tx.contactoComercial.updateMany).not.toHaveBeenCalled()
  })
  it("no añade historial si pierde la carrera de actualización", async () => {
    tx.contactoComercial.findUnique.mockResolvedValue({ id: "c", version: 0 })
    tx.contactoComercial.updateMany.mockResolvedValue({ count: 0 })
    await expect(guardarContacto(input(), "c")).rejects.toThrow("Otro cambio")
    expect(tx.eventoComercial.create).not.toHaveBeenCalled()
  })
  it("un duplicado se revisa, nunca se fusiona por correo", async () => {
    tx.contactoComercial.findFirst.mockResolvedValue({ id: "otro" })
    await expect(guardarContacto(input())).rejects.toThrow("Ya existe")
    expect(tx.contactoComercial.create).not.toHaveBeenCalled()
  })
  it("un posible duplicado se registra si el admin confirma que es otra persona", async () => {
    tx.contactoComercial.findFirst.mockResolvedValue({ id: "otro", nombre: "Ana", negocio: "Negocio" })
    await guardarContacto({ ...input(), confirmar_duplicado: true })
    expect(tx.contactoComercial.findFirst).not.toHaveBeenCalled()
    expect(tx.contactoComercial.create).toHaveBeenCalledWith({ data: expect.not.objectContaining({ confirmar_duplicado: true }) })
  })
  it("vincula el resultado cuando el borrador ya fue promovido", async () => {
    tx.wizardSession.findUnique.mockResolvedValue({ lead_id: "l" })
    tx.lead.findUnique.mockResolvedValue({ id: "l" })
    await guardarContacto({ ...input(), wizard_session_id: "s" })
    expect(tx.contactoComercial.create).toHaveBeenCalledWith({ data: expect.objectContaining({ lead_id: "l", wizard_session_id: "s" }) })
  })
  it("no sustituye un diagnóstico ya vinculado", async () => {
    tx.contactoComercial.findUnique.mockResolvedValue({ id: "c", version: 0, lead_id: "anterior" })
    await expect(guardarContacto({ ...input(), lead_id: "otro" }, "c")).rejects.toThrow("sustituir")
  })
  it("rechaza borradores vencidos", async () => {
    tx.wizardSession.findUnique.mockResolvedValue({ lead_id: null, purge_at: new Date(0) })
    await expect(guardarContacto({ ...input(), wizard_session_id: "s" })).rejects.toThrow("disponible")
  })
  it("una respuesta requiere reemplazar o reprogramar la acción anterior", async () => {
    const datos = input()
    tx.contactoComercial.findUnique.mockResolvedValue({ ...datos, siguiente_fecha: new Date(datos.siguiente_fecha!) })
    await expect(guardarContacto({ ...datos, tipo: "respuesta", etapa: "seguimiento" }, "c")).rejects.toThrow("Revisa la siguiente acción")
  })
})


describe("transiciones al avanzar el diagnóstico", () => {
  it("no permite marcar completo un diagnóstico sin resultado", async () => {
    tx.lead.findUnique.mockResolvedValue({ id: "l", diagnostico_v2: null, diagnostico_ia: null })
    await expect(guardarContacto({ ...input(), lead_id: "l", etapa: "diagnostico_completo" })).rejects.toThrow("con resultado")
  })
  it("al terminar propone revisar hallazgos, sin mandar mensajes", async () => {
    tx.contactoComercial.findUnique.mockResolvedValue({ id: "c", version: 0, etapa: "diagnostico_pendiente" })
    await registrarDiagnostico("l")
    expect(tx.contactoComercial.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ etapa: "diagnostico_completo", siguiente_tipo: "interna", siguiente_fecha: expect.any(Date) }) }))
    expect(tx.eventoComercial.create).toHaveBeenCalledTimes(1)
  })
  it.each(["declinado", "cerrado", "pausado", "videollamada_confirmada"])("el resultado no reabre ni reemplaza el siguiente paso de %s", async etapa => {
    tx.contactoComercial.findUnique.mockResolvedValue({ id: "c", version: 0, etapa })
    await registrarDiagnostico("l")
    expect(tx.contactoComercial.updateMany.mock.calls[0][0].data).toEqual({ version: { increment: 1 } })
  })
  it("no duplica un hito en un reintento", async () => {
    tx.contactoComercial.findUnique.mockResolvedValue({ id: "c" })
    tx.eventoComercial.findUnique.mockResolvedValue({ id: "evento" })
    await registrarDiagnostico("l")
    expect(tx.contactoComercial.updateMany).not.toHaveBeenCalled()
  })
})
