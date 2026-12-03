import { beforeEach, describe, expect, it, vi } from "vitest"
import type { EntradaAuditoria } from "@/lib/agentes/core/auditoria"

// El envoltorio de las rutas de agente se prueba con la autenticación, el cupo
// y la bitácora simulados: lo que se mira aquí es la forma de la respuesta y
// que todos los caminos queden registrados.
const bitacora: EntradaAuditoria[] = []
const auth = vi.fn()
const limite = vi.fn()
const limitePorIp = vi.fn()
const cupoDeBitacora = vi.fn()

vi.mock("@/lib/agentes/core/auth", () => ({
  autenticarAgente: (...args: unknown[]) => auth(...args),
}))
// B1 agrega el cupo por IP y el tope de rechazos al módulo, así que el doble
// tiene que exportarlos también.
vi.mock("@/lib/agentes/core/rate-limit", () => ({
  revisarLimite: (...args: unknown[]) => limite(...args),
  revisarLimitePorIp: (...args: unknown[]) => limitePorIp(...args),
  // M-1: la lectura no consume; esto es lo que consume, y solo en los rechazos.
  registrarRechazoPorIp: async () => {},
  puedeRegistrarRechazo: (...args: unknown[]) => cupoDeBitacora(...args),
  TOPE_RECHAZOS: 5,
  segundosDeEspera: () => 7,
}))
vi.mock("@/lib/agentes/core/auditoria", () => ({
  registrarAuditoria: async (e: EntradaAuditoria) => void bitacora.push(e),
  registrarAuditoriaEnSegundoPlano: (e: EntradaAuditoria) => void bitacora.push(e),
}))

import { ErrorDeAgente, respuestaOk, rutaAgente } from "@/lib/agentes/core/respuesta"
import { ConflictoDeIdempotencia, IdempotenciaEnCurso } from "@/lib/agentes/core/idempotencia"

const AUTENTICADO = {
  ok: true,
  agente: { credencialId: "cred-1", agente: "lisboa", permisos: ["fichas:read"], via: "base" },
}
const CON_CUPO = { success: true, limit: 60, remaining: 59, reset: 0, degradado: false }

const TOKEN = "brj_lisboa_secretazo"
const peticion = () =>
  new Request("http://x/api/agentes/v1/pendientes", { headers: { authorization: `Bearer ${TOKEN}` } })

beforeEach(() => {
  bitacora.length = 0
  auth.mockReset()
  limite.mockReset()
  limitePorIp.mockReset()
  cupoDeBitacora.mockReset()
  auth.mockResolvedValue(AUTENTICADO)
  limite.mockResolvedValue(CON_CUPO)
  limitePorIp.mockResolvedValue(CON_CUPO)
  cupoDeBitacora.mockResolvedValue({ registrar: true, masivo: false, intentos: 1 })
})

describe("rutaAgente", () => {
  it("deja pasar al agente con cupo y envuelve la respuesta con la versión", async () => {
    const ruta = rutaAgente({ agente: "lisboa", permiso: "fichas:read", accion: "ficha.leer" }, async () =>
      respuestaOk({ cliente_id: "abc" }),
    )
    const r = await ruta(peticion())
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ version: 1, cliente_id: "abc" })
    expect(bitacora.at(-1)).toMatchObject({ accion: "ficha.leer", resultado: "ok", status_http: 200 })
  })

  it("traduce el rechazo de autenticación y lo registra sin el token", async () => {
    auth.mockResolvedValue({
      ok: false,
      rechazo: { status: 401, codigo: "no_autorizado", mensaje: "No autorizado", motivo: "credencial_revocada" },
    })
    const ruta = rutaAgente({ agente: "lisboa", permiso: "fichas:read", accion: "ficha.leer" }, async () => {
      throw new Error("no debería llegar aquí")
    })
    const r = await ruta(peticion())
    expect(r.status).toBe(401)
    expect(await r.json()).toEqual({ version: 1, error: { codigo: "no_autorizado", mensaje: "No autorizado" } })

    const entrada = bitacora.at(-1)!
    expect(entrada).toMatchObject({ accion: "auth.rechazo", resultado: "rechazado", status_http: 401 })
    expect(entrada.detalle).toEqual({ motivo: "credencial_revocada", permiso: "fichas:read" })
    expect(JSON.stringify(entrada)).not.toContain(TOKEN)
  })

  it("devuelve 403 cuando falta el scope", async () => {
    auth.mockResolvedValue({
      ok: false,
      rechazo: { status: 403, codigo: "sin_permiso", mensaje: "Sin permiso para esta acción", motivo: "falta_scope" },
    })
    const ruta = rutaAgente({ agente: "lisboa", permiso: "borradores:write", accion: "borrador.crear" }, async () =>
      respuestaOk({}),
    )
    const r = await ruta(peticion())
    expect(r.status).toBe(403)
    expect((await r.json()).error.codigo).toBe("sin_permiso")
  })

  it("al pasarse del cupo responde 429 con Retry-After y no corre la acción", async () => {
    limite.mockResolvedValue({ success: false, limit: 20, remaining: 0, reset: Date.now() + 7000, degradado: false })
    const accion = vi.fn()
    const ruta = rutaAgente({ agente: "lisboa", permiso: "borradores:write", accion: "borrador.crear" }, async () => {
      accion()
      return respuestaOk({})
    })
    const r = await ruta(peticion())
    expect(r.status).toBe(429)
    expect(r.headers.get("Retry-After")).toBe("7")
    expect(accion).not.toHaveBeenCalled()
    expect(bitacora.at(-1)).toMatchObject({ resultado: "rechazado", status_http: 429 })
  })

  it("anota cuando el límite degradó por no tener Redis, pero deja pasar", async () => {
    limite.mockResolvedValue({ success: true, limit: 0, remaining: 0, reset: 0, degradado: true })
    const ruta = rutaAgente({ agente: "lisboa", permiso: "fichas:read", accion: "ficha.leer" }, async () =>
      respuestaOk({}),
    )
    expect((await ruta(peticion())).status).toBe(200)
    expect(bitacora.some((e) => e.accion === "limite.degradado")).toBe(true)
  })

  it("convierte el conflicto de idempotencia en 409 y lo marca como duplicado", async () => {
    const ruta = rutaAgente({ agente: "lisboa", permiso: "borradores:write", accion: "borrador.crear" }, async () => {
      throw new ConflictoDeIdempotencia()
    })
    const r = await ruta(peticion())
    expect(r.status).toBe(409)
    expect((await r.json()).error.codigo).toBe("conflicto")
    expect(bitacora.at(-1)).toMatchObject({ resultado: "duplicado", status_http: 409 })
  })

  it("respeta el código que pide la ruta con ErrorDeAgente", async () => {
    const ruta = rutaAgente({ agente: "lisboa", permiso: "borradores:write", accion: "borrador.crear" }, async () => {
      throw new ErrorDeAgente("validacion", "Falta consentimiento para ese canal")
    })
    const r = await ruta(peticion())
    expect(r.status).toBe(422)
    expect((await r.json()).error).toEqual({
      codigo: "validacion",
      mensaje: "Falta consentimiento para ese canal",
    })
  })

  it("un error inesperado no se filtra al agente: 500 genérico y constancia", async () => {
    const ruta = rutaAgente({ agente: "lisboa", permiso: "fichas:read", accion: "ficha.leer" }, async () => {
      throw new Error("la base se cayó con detalles internos")
    })
    const r = await ruta(peticion())
    expect(r.status).toBe(500)
    const cuerpo = await r.json()
    expect(cuerpo.error.codigo).toBe("error_interno")
    expect(JSON.stringify(cuerpo)).not.toContain("detalles internos")
    expect(bitacora.at(-1)).toMatchObject({ resultado: "error", status_http: 500 })
  })
})

describe("B1 · cupo por IP antes de autenticar", () => {
  it("al pasarse responde 429 y no autentica ni escribe en la bitácora", async () => {
    limitePorIp.mockResolvedValue({ success: false, limit: 120, remaining: 0, reset: Date.now() + 7000, degradado: false })
    const ruta = rutaAgente({ agente: "lisboa", permiso: "fichas:read", accion: "ficha.leer" }, async () =>
      respuestaOk({}),
    )
    const r = await ruta(peticion())
    expect(r.status).toBe(429)
    expect(r.headers.get("Retry-After")).toBe("7")
    // Lo que importa: no se consultó la credencial ni se escribió nada.
    expect(auth).not.toHaveBeenCalled()
    expect(bitacora).toHaveLength(0)
  })

  it("con cupo por IP disponible sigue su curso normal", async () => {
    const ruta = rutaAgente({ agente: "lisboa", permiso: "fichas:read", accion: "ficha.leer" }, async () =>
      respuestaOk({ ok: true }),
    )
    expect((await ruta(peticion())).status).toBe(200)
    expect(auth).toHaveBeenCalledTimes(1)
  })
})

describe("B1 · la bitácora de rechazos tiene tope", () => {
  const sinToken = () => {
    auth.mockResolvedValue({
      ok: false,
      rechazo: { status: 401, codigo: "no_autorizado", mensaje: "No autorizado", motivo: "credencial_desconocida" },
    })
    return rutaAgente({ agente: "lisboa", permiso: "fichas:read", accion: "ficha.leer" }, async () => respuestaOk({}))
  }

  it("mil tokens inventados dejan 5 filas y una de rechazo masivo", async () => {
    const ruta = sinToken()
    let intentos = 0
    cupoDeBitacora.mockImplementation(async () => {
      intentos++
      if (intentos <= 5) return { registrar: true, masivo: false, intentos }
      if (intentos === 6) return { registrar: true, masivo: true, intentos }
      return { registrar: false, masivo: false, intentos }
    })

    for (let i = 0; i < 1000; i++) expect((await ruta(peticion())).status).toBe(401)

    const rechazos = bitacora.filter((e) => e.accion === "auth.rechazo")
    const masivos = bitacora.filter((e) => e.accion === "auth.rechazo_masivo")
    expect(rechazos).toHaveLength(5)
    expect(masivos).toHaveLength(1)
    expect(masivos[0].detalle).toEqual({ intentos_en_ventana: 6, tope: 5 })
    // Ni en la fila masiva se filtra el token.
    expect(JSON.stringify(bitacora)).not.toContain(TOKEN)
  })

  it("un éxito se registra siempre, aunque el tope de rechazos esté agotado", async () => {
    cupoDeBitacora.mockResolvedValue({ registrar: false, masivo: false, intentos: 99 })
    const ruta = rutaAgente({ agente: "lisboa", permiso: "fichas:read", accion: "ficha.leer" }, async () =>
      respuestaOk({}),
    )
    expect((await ruta(peticion())).status).toBe(200)
    expect(bitacora.filter((e) => e.resultado === "ok")).toHaveLength(1)
  })
})

describe("B2 · una solicitud en curso con la misma clave", () => {
  it("responde 409 con Retry-After y lo marca como duplicado", async () => {
    const ruta = rutaAgente({ agente: "lisboa", permiso: "borradores:write", accion: "borrador.crear" }, async () => {
      throw new IdempotenciaEnCurso(3)
    })
    const r = await ruta(peticion())
    expect(r.status).toBe(409)
    expect(r.headers.get("Retry-After")).toBe("3")
    expect((await r.json()).error.codigo).toBe("conflicto")
    expect(bitacora.at(-1)).toMatchObject({ resultado: "duplicado", status_http: 409 })
    expect(bitacora.at(-1)?.detalle).toEqual({ motivo: "solicitud_en_curso" })
  })
})
