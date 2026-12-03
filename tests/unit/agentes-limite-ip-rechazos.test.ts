// M-1 — El cupo por IP contaba TODAS las peticiones, así que un agente
// legítimo trabajando rápido, o detrás de una IP compartida, se chocaba con
// un 429 que no le tocaba. Ahora solo cuentan los rechazos: la lectura no
// consume y lo que consume se llama únicamente cuando la autenticación falla.
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { EntradaAuditoria } from "@/lib/agentes/core/auditoria"

const bitacora: EntradaAuditoria[] = []
const buscarCredencial = vi.fn()
const sellarCredencial = vi.fn()

vi.mock("@/lib/agentes/core/auditoria", () => ({
  registrarAuditoria: async (e: EntradaAuditoria) => void bitacora.push(e),
  registrarAuditoriaEnSegundoPlano: (e: EntradaAuditoria) => void bitacora.push(e),
}))
vi.mock("@/lib/prisma", () => ({
  prisma: {
    agenteCredencial: {
      findUnique: (...a: unknown[]) => buscarCredencial(...a),
      update: (...a: unknown[]) => sellarCredencial(...a),
    },
  },
}))

import { reiniciarMemoria } from "@/lib/auth/login-limite"
import { autorizarAgenteConLimites } from "@/lib/agentes/core/auth"

const CREDENCIAL = {
  id: "cred-kioto",
  agente: "kioto",
  nombre: "Kioto de pruebas",
  token_hash: "no-importa",
  prefijo: "abcd1234",
  permisos: ["visitas:read", "visitas:write"],
  activo: true,
  expira_at: null,
  revocada_at: null,
  last_used_at: null,
  creada_por: null,
  created_at: new Date(),
  updated_at: new Date(),
}

const IP = "203.0.113.7"
const peticion = (token = "brj_kioto_valido") =>
  new Request("http://x/api/agente/visitas/v1/resultado", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "x-forwarded-for": IP },
  })

const autorizar = (token?: string) =>
  autorizarAgenteConLimites(peticion(token), {
    agente: "kioto",
    permiso: "visitas:write",
    accion: "visita.resultado",
  })

beforeEach(() => {
  bitacora.length = 0
  buscarCredencial.mockReset()
  sellarCredencial.mockReset()
  sellarCredencial.mockResolvedValue({})
  reiniciarMemoria()
  // El cupo por IP se prueba sin Redis, que es como corren las pruebas: ahí
  // vale el respaldo en memoria, que también es de solo lectura.
  process.env.AGENTES_LIMITE_IP_POR_MINUTO = "10"
  process.env.AGENTE_VISITAS_TOKEN = ""
  delete process.env.AGENTES_LIMITE_MODO
})

describe("un token válido nunca gasta cupo por IP", () => {
  it("200 peticiones autenticadas desde la misma IP pasan todas", async () => {
    buscarCredencial.mockResolvedValue(CREDENCIAL)
    for (let i = 0; i < 200; i++) {
      const r = await autorizar()
      expect(r.tipo, `petición ${i + 1}`).toBe("ok")
    }
  })

  it("y después de esas 200, un rechazo sigue teniendo su cupo entero", async () => {
    buscarCredencial.mockResolvedValue(CREDENCIAL)
    for (let i = 0; i < 200; i++) await autorizar()

    // El primer token inválido no debe encontrarse con el cupo agotado.
    buscarCredencial.mockResolvedValue(null)
    expect((await autorizar("brj_kioto_inventado")).tipo).toBe("no_autorizado")
  })
})

describe("los rechazos sí lo gastan", () => {
  it("al pasarse del cupo deja de consultar la base", async () => {
    buscarCredencial.mockResolvedValue(null)
    // 10 de cupo: los 10 primeros son rechazos normales.
    for (let i = 0; i < 10; i++) {
      expect((await autorizar("brj_kioto_inventado")).tipo, `rechazo ${i + 1}`).toBe("no_autorizado")
    }

    const consultasAntes = buscarCredencial.mock.calls.length
    const r = await autorizar("brj_kioto_inventado")
    expect(r.tipo).toBe("limite")
    // Lo que importa: ya no se consulta la credencial.
    expect(buscarCredencial.mock.calls.length).toBe(consultasAntes)
  })

  it("avisa en el log sin la IP ni el token", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    buscarCredencial.mockResolvedValue(null)
    for (let i = 0; i < 11; i++) await autorizar("brj_kioto_inventado")

    const avisos = warn.mock.calls.map((c) => String(c[0])).filter((m) => m.includes("cupo por IP"))
    expect(avisos.length).toBeGreaterThan(0)
    for (const aviso of avisos) {
      expect(aviso).not.toContain(IP)
      expect(aviso).not.toContain("brj_kioto")
    }
    warn.mockRestore()
  })

  it("un token válido vuelve a pasar aunque otra IP esté bloqueada", async () => {
    buscarCredencial.mockResolvedValue(null)
    for (let i = 0; i < 11; i++) await autorizar("brj_kioto_inventado")

    // Otra IP, con credencial buena.
    buscarCredencial.mockResolvedValue(CREDENCIAL)
    const otra = await autorizarAgenteConLimites(
      new Request("http://x/api/agente/visitas/v1/resultado", {
        method: "POST",
        headers: { authorization: "Bearer brj_kioto_valido", "x-forwarded-for": "198.51.100.1" },
      }),
      { agente: "kioto", permiso: "visitas:write", accion: "visita.resultado" },
    )
    expect(otra.tipo).toBe("ok")
  })

  it("con el cupo en 0 ni los rechazos lo activan", async () => {
    process.env.AGENTES_LIMITE_IP_POR_MINUTO = "0"
    buscarCredencial.mockResolvedValue(null)
    for (let i = 0; i < 50; i++) {
      expect((await autorizar("brj_kioto_inventado")).tipo).toBe("no_autorizado")
    }
  })
})
