import { beforeEach, describe, expect, it, vi } from "vitest"
import { randomUUID } from "node:crypto"
import { ContactoSchema } from "@/lib/comercial/contracts"

const mock = vi.hoisted(() => ({ findUnique: vi.fn(), updateMany: vi.fn(), send: vi.fn(), token: vi.fn(), requireAdmin: vi.fn() }))
vi.mock("@/lib/prisma", () => ({ prisma: { lead: { findUnique: mock.findUnique, updateMany: mock.updateMany } } }))
vi.mock("@/lib/email", () => ({ sendDiagnosticoEmail: mock.send }))
vi.mock("@/lib/public-result-access", () => ({ createPublicResultAccess: mock.token }))
import { sendDiagnosticoEmailOnce } from "@/lib/diagnostico/send-email"
import type { DiagnosticoResult } from "@/lib/diagnostico/schemas"
const resultado = {} as DiagnosticoResult
function datos(extra: Record<string, unknown> = {}) {
  return { nombre: "Ana", negocio: "Negocio", origen: "Evento", email: null, telefono: null, canal: "sin_canal", etapa: "contacto_inicial", siguiente_accion: "Revisar notas", siguiente_tipo: "interna", siguiente_fecha: "2026-11-01T16:00:00.000Z", llamada_confirmada_at: null, lead_id: null, wizard_session_id: null, nota: "Primer encuentro", tipo: "registro", request_id: randomUUID(), version: 0, ...extra }
}
describe("reglas comerciales sin proveedores", () => {
  it("admite contacto sin correo, teléfono ni diagnóstico", () => { expect(ContactoSchema.safeParse(datos()).success).toBe(true) })
  it.each([{ siguiente_fecha: null }, { siguiente_accion: "" }, { siguiente_tipo: "email" }, { siguiente_tipo: "whatsapp" }, { etapa: "inventada" }, { etapa: "videollamada_confirmada", siguiente_tipo: "preparar" }, { tipo: "respuesta" }, { nota: "" }, { siguiente_fecha: "sin fecha" }, { email: "no-correo" }])("rechaza estados incompletos o canales inexistentes: %j", extra => { expect(ContactoSchema.safeParse(datos(extra)).success).toBe(false) })
  it.each(["pausado", "intervencion_humana"])("%s sólo permite una revisión interna", etapa => {
    expect(ContactoSchema.safeParse(datos({ etapa })).success).toBe(true)
    expect(ContactoSchema.safeParse(datos({ etapa, siguiente_tipo: "email", email: "ana@example.com" })).success).toBe(false)
  })
  it.each(["cerrado", "declinado"])("%s exige cancelar la siguiente acción", etapa => {
    expect(ContactoSchema.safeParse(datos({ etapa })).success).toBe(false)
    expect(ContactoSchema.safeParse(datos({ etapa, siguiente_accion: null, siguiente_tipo: null, siguiente_fecha: null })).success).toBe(true)
  })
  it("una reserva confirmada cambia invitaciones por preparación", () => {
    const confirmado = { etapa: "videollamada_confirmada", llamada_confirmada_at: "2026-11-02T16:00:00.000Z", siguiente_tipo: "preparar" }
    expect(ContactoSchema.safeParse(datos(confirmado)).success).toBe(true)
    expect(ContactoSchema.safeParse(datos({ ...confirmado, siguiente_tipo: "invitar", email: "ana@example.com" })).success).toBe(false)
  })
})
describe("reclamación de correo independiente de la etapa", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mock.findUnique.mockResolvedValue({ nombre: "Ana", email: "ana@example.com", estado_pipeline: "wizard_completado", diagnostico_email_claimed_at: null })
    mock.updateMany.mockResolvedValue({ count: 1 })
    mock.token.mockResolvedValue("token")
    mock.send.mockResolvedValue("sent")
  })
  it("no reenvía si el correo ya se reclamó, aunque la etapa retroceda", async () => {
    mock.findUnique.mockResolvedValue({ estado_pipeline: "wizard_completado", diagnostico_email_claimed_at: new Date() })
    expect(await sendDiagnosticoEmailOnce("l", resultado)).toBe("already_sent")
    expect(mock.send).not.toHaveBeenCalled()
  })
  it.each(["llamada_agendada", "archivado", "cerrado"])("no revive envío desde %s", async estado_pipeline => {
    mock.findUnique.mockResolvedValue({ estado_pipeline, diagnostico_email_claimed_at: null })
    expect(await sendDiagnosticoEmailOnce("l", resultado)).toBe("skipped_stage")
    expect(mock.send).not.toHaveBeenCalled()
  })
  it("sólo quien obtiene la reclamación envía", async () => {
    mock.updateMany.mockResolvedValueOnce({ count: 0 })
    expect(await sendDiagnosticoEmailOnce("l", resultado)).toBe("already_sent")
    expect(mock.send).not.toHaveBeenCalled()
  })
  it("libera la reclamación cuando no hay proveedor", async () => {
    mock.send.mockResolvedValue("not_configured")
    expect(await sendDiagnosticoEmailOnce("l", resultado)).toBe("not_configured")
    expect(mock.updateMany).toHaveBeenLastCalledWith(expect.objectContaining({ data: { diagnostico_email_claimed_at: null } }))
  })
  it("no libera la reclamación si el proveedor entregó pero falló actualizar la etapa", async () => {
    mock.updateMany.mockResolvedValueOnce({ count: 1 }).mockRejectedValueOnce(new Error("db"))
    await expect(sendDiagnosticoEmailOnce("l", resultado)).rejects.toThrow("db")
    expect(mock.updateMany).toHaveBeenCalledTimes(2)
    expect(mock.send).toHaveBeenCalledTimes(1)
  })
})
