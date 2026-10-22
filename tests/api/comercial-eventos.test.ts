import { afterAll, describe, expect, it, vi } from "vitest"
import { randomUUID } from "node:crypto"
import { base } from "../support/base"

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../support/base")).base }))
vi.mock("@/lib/email", () => ({ sendDiagnosticoEmail: vi.fn(async () => "sent") }))
vi.mock("@/lib/public-result-access", () => ({ createPublicResultAccess: vi.fn(async () => "token-sintetico") }))
import { sendDiagnosticoEmail } from "@/lib/email"
import { sendDiagnosticoEmailOnce } from "@/lib/diagnostico/send-email"
import { registrarDiagnostico } from "@/lib/comercial/events"
import type { DiagnosticoResult } from "@/lib/diagnostico/schemas"
const resultado = {} as DiagnosticoResult
async function lead() {
  return base.lead.create({ data: { nombre: "Prueba correo", email: `${randomUUID()}@example.com`, industria: "otra", tamano_empresa: "solo", dolores_principales: [], herramientas_actuales: [], presupuesto: "no_definido", urgencia: "solo_explorando" } })
}
afterAll(() => base.$disconnect())
describe("eventos y envío existentes", () => {
  it("un cambio de etapa no reenvía el diagnóstico; dos llamadas concurrentes reclaman un solo envío", async () => {
    const l = await lead()
    vi.mocked(sendDiagnosticoEmail).mockClear()
    const estados = await Promise.all([sendDiagnosticoEmailOnce(l.id, resultado), sendDiagnosticoEmailOnce(l.id, resultado)])
    expect(estados.sort()).toEqual(["already_sent", "sent"])
    expect(sendDiagnosticoEmail).toHaveBeenCalledTimes(1)
    await base.lead.update({ where: { id: l.id }, data: { estado_pipeline: "wizard_completado" } })
    expect(await sendDiagnosticoEmailOnce(l.id, resultado)).toBe("already_sent")
    expect(sendDiagnosticoEmail).toHaveBeenCalledTimes(1)
  })
  it("sin proveedor, libera la reclamación y conserva la etapa", async () => {
    const l = await lead()
    vi.mocked(sendDiagnosticoEmail).mockResolvedValueOnce("not_configured")
    expect(await sendDiagnosticoEmailOnce(l.id, resultado)).toBe("not_configured")
    const actual = await base.lead.findUniqueOrThrow({ where: { id: l.id } })
    expect(actual.estado_pipeline).toBe("wizard_completado")
    expect(actual.diagnostico_email_claimed_at).toBeNull()
  })
  it("el hito de diagnóstico se conserva una vez y no reactiva a quien declinó", async () => {
    const l = await lead()
    const c = await base.contactoComercial.create({ data: { nombre: "QA hito", negocio: "QA", origen: "prueba", lead_id: l.id, etapa: "declinado" } })
    await registrarDiagnostico(l.id)
    await registrarDiagnostico(l.id)
    const actual = await base.contactoComercial.findUniqueOrThrow({ where: { id: c.id }, include: { eventos: true } })
    expect(actual.eventos).toHaveLength(1)
    expect(actual.etapa).toBe("declinado")
    expect(actual.siguiente_fecha).toBeNull()
  })
})
