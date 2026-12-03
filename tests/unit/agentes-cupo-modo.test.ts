// B4 — Kioto y Estocolmo no tenían cupo aunque el núcleo ya lo soportaba.
//
// Arranca en «observar» a propósito: Kioto sube las capturas de una visita de
// una en una, hasta 40, y todas cuentan como escritura. Con el cupo viejo de
// 20/min una visita legítima se habría llevado un 429 a media subida, y nadie
// sabe todavía si su rutina reintenta.
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { EntradaAuditoria } from "@/lib/agentes/core/auditoria"

const bitacora: EntradaAuditoria[] = []
const buscarCredencial = vi.fn()
const limite = vi.fn()
const limitePorIp = vi.fn()
const cupoDeBitacora = vi.fn()
const puedeAnotar = vi.fn()

vi.mock("@/lib/agentes/core/auditoria", () => ({
  registrarAuditoria: async (e: EntradaAuditoria) => void bitacora.push(e),
  registrarAuditoriaEnSegundoPlano: (e: EntradaAuditoria) => void bitacora.push(e),
}))
vi.mock("@/lib/agentes/core/rate-limit", () => ({
  revisarLimite: (...a: unknown[]) => limite(...a),
  revisarLimitePorIp: (...a: unknown[]) => limitePorIp(...a),
  // M-1: la lectura no consume; esto es lo que consume, y solo en los rechazos.
  registrarRechazoPorIp: async () => {},
  puedeRegistrarRechazo: (...a: unknown[]) => cupoDeBitacora(...a),
  puedeAnotarExcesoObservado: (...a: unknown[]) => puedeAnotar(...a),
  modoDelLimite: () => (process.env.AGENTES_LIMITE_MODO === "bloquear" ? "bloquear" : "observar"),
  segundosDeEspera: () => 9,
  TOPE_RECHAZOS: 5,
}))
// Se simula la BASE, no la autenticación: así corre el camino de verdad y la
// prueba no se queda mirando un doble de sí misma.
vi.mock("@/lib/prisma", () => ({
  prisma: {
    agenteCredencial: {
      findUnique: (...a: unknown[]) => buscarCredencial(...a),
      update: vi.fn(async () => ({})),
    },
  },
}))

import { autorizarAgenteConLimites } from "@/lib/agentes/core/auth"

const CON_CUPO = { success: true, limit: 60, remaining: 59, reset: 0, degradado: false }
const SIN_CUPO = { success: false, limit: 20, remaining: 0, reset: Date.now() + 9000, degradado: false }
/** Una credencial de Kioto, como la devolvería la base. */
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

const peticion = () =>
  new Request("http://x/api/agente/visitas/v1/capturas", {
    method: "POST",
    headers: { authorization: "Bearer brj_kioto_secretazo", "x-forwarded-for": "203.0.113.7" },
  })

const autorizar = () =>
  autorizarAgenteConLimites(peticion(), {
    agente: "kioto",
    permiso: "visitas:write",
    accion: "visita.captura",
    recurso: "visita:v1",
  })

beforeEach(() => {
  bitacora.length = 0
  for (const m of [buscarCredencial, limite, limitePorIp, cupoDeBitacora, puedeAnotar]) m.mockReset()
  buscarCredencial.mockResolvedValue(CREDENCIAL)
  limite.mockResolvedValue(CON_CUPO)
  limitePorIp.mockResolvedValue(CON_CUPO)
  cupoDeBitacora.mockResolvedValue({ registrar: true, masivo: false, intentos: 1 })
  puedeAnotar.mockResolvedValue(true)
  delete process.env.AGENTES_LIMITE_MODO
  // Sin camino de transición: el 401 tiene que venir de la base, no de que
  // quien corre las pruebas tenga la variable exportada.
  process.env.AGENTE_VISITAS_TOKEN = ""
})

describe("modo observar (el de arranque)", () => {
  it("al excederse el cupo la petición PASA y queda anotada", async () => {
    limite.mockResolvedValue(SIN_CUPO)
    const r = await autorizar()
    expect(r.tipo).toBe("ok")
    const anotacion = bitacora.find((e) => e.accion === "limite.excedido_observado")
    expect(anotacion).toBeTruthy()
    expect(anotacion?.resultado).toBe("ok")
    expect(anotacion?.detalle).toMatchObject({ modo: "observar", espera_s: 9 })
  })

  it("la anotación tiene tope: una por agente y por minuto", async () => {
    limite.mockResolvedValue(SIN_CUPO)
    puedeAnotar.mockResolvedValue(false)
    const r = await autorizar()
    expect(r.tipo).toBe("ok")
    expect(bitacora.filter((e) => e.accion === "limite.excedido_observado")).toHaveLength(0)
  })

  it("una bandera vacía o inventada también es observar", async () => {
    limite.mockResolvedValue(SIN_CUPO)
    for (const valor of ["", "observar", "bloquear-ya", "BLOQUEAR"]) {
      process.env.AGENTES_LIMITE_MODO = valor
      expect((await autorizar()).tipo, valor).toBe("ok")
    }
  })
})

describe("modo bloquear (cuando el dueño lo decida)", () => {
  it("responde límite con los segundos de espera y lo registra", async () => {
    process.env.AGENTES_LIMITE_MODO = "bloquear"
    limite.mockResolvedValue(SIN_CUPO)
    const r = await autorizar()
    expect(r).toEqual({ tipo: "limite", espera: 9 })
    const fila = bitacora.find((e) => e.accion === "limite.excedido")
    expect(fila).toMatchObject({ resultado: "rechazado", status_http: 429 })
  })
})

describe("el cupo por IP se aplica en los dos modos", () => {
  it("protege de tokens inventados, no del uso legítimo", async () => {
    limitePorIp.mockResolvedValue({ ...SIN_CUPO })
    const r = await autorizar()
    expect(r).toEqual({ tipo: "limite", espera: 9 })
    // No llegó ni a consultar la credencial ni a escribir.
    expect(buscarCredencial).not.toHaveBeenCalled()
    expect(bitacora).toHaveLength(0)
  })
})

describe("el 401 sigue siendo 401", () => {
  it("un token inválido devuelve no_autorizado y queda en la bitácora", async () => {
    // Sin fila en la base y sin variable de transición: 401, como siempre.
    buscarCredencial.mockResolvedValue(null)
    const r = await autorizar()
    expect(r.tipo).toBe("no_autorizado")
    expect(bitacora.at(-1)?.accion).toBe("auth.rechazo")
    // Nunca el token.
    expect(JSON.stringify(bitacora)).not.toContain("secretazo")
  })

  it("con el tope de rechazos agotado no se escribe, pero sigue siendo 401", async () => {
    buscarCredencial.mockResolvedValue(null)
    cupoDeBitacora.mockResolvedValue({ registrar: false, masivo: false, intentos: 99 })
    expect((await autorizar()).tipo).toBe("no_autorizado")
    expect(bitacora).toHaveLength(0)
  })
})

describe("40 capturas seguidas no se bloquean", () => {
  it("con el cupo de Kioto (120/min) una visita completa pasa", async () => {
    // El limitador real contaría 41 escrituras; con 120 de cupo, pasa.
    let usadas = 0
    limite.mockImplementation(async () => {
      usadas++
      return usadas <= 120 ? CON_CUPO : SIN_CUPO
    })
    for (let i = 0; i < 41; i++) {
      expect((await autorizar()).tipo, `captura ${i + 1}`).toBe("ok")
    }
    expect(bitacora.filter((e) => e.accion === "limite.excedido_observado")).toHaveLength(0)
  })
})
