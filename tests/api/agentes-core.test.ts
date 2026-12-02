// Núcleo de agentes (PR2) contra la base real y las rutas reales de Kioto y
// Estocolmo: lo que importa aquí es que las credenciales de la base funcionen,
// que el camino viejo por variable de entorno siga intacto, y que un token no
// abra la puerta de otro agente.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { randomUUID } from "node:crypto"
import { base } from "../support/base"
import { PUERTO_API } from "../support/vitest-servidor"

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../support/base")).base }))
import { autenticarAgente } from "@/lib/agentes/core/auth"
import {
  conIdempotencia,
  ConflictoDeIdempotencia,
  hashDeEntrada,
  IdempotenciaEnCurso,
} from "@/lib/agentes/core/idempotencia"
import { registrarAuditoria } from "@/lib/agentes/core/auditoria"
import { generarToken, hashToken, prefijoDeToken } from "@/lib/agentes/core/tokens"

const API = `http://127.0.0.1:${PUERTO_API}`
// El mismo valor que fija tests/support/entorno.mjs para el servidor.
const TOKEN_VALIDADOR_ENV = "validador-de-pruebas"

type Extra = { activo?: boolean; revocada_at?: Date | null; expira_at?: Date | null }

async function credencial(agente: string, permisos: string[], extra: Extra = {}) {
  const token = generarToken(agente as "lisboa")
  await base.agenteCredencial.create({
    data: {
      agente,
      nombre: `${agente} de pruebas ${randomUUID().slice(0, 8)}`,
      token_hash: hashToken(token),
      prefijo: prefijoDeToken(token),
      permisos,
      ...extra,
    },
  })
  return token
}

const conToken = (token: string | null) =>
  new Request("http://x/api/agentes/v1/pendientes", {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  })

async function nuevaValidacion() {
  const lead = await base.lead.create({
    data: {
      nombre: "Prueba núcleo de agentes",
      email: `agentes-${randomUUID()}@example.com`,
      industria: "servicios",
      tamano_empresa: "2_5",
      dolores_principales: ["ventas"],
      herramientas_actuales: ["whatsapp"],
      presupuesto: "no_se",
      urgencia: "explorando",
    },
  })
  const validacion = await base.validacion.create({
    data: { lead_id: lead.id, version_catalogo: 4, enviado: { id: "x" } },
  })
  return validacion.id
}

const pedirPayload = (id: string, token: string | null) =>
  fetch(`${API}/api/validador/${id}/payload`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })

beforeAll(async () => {
  // La prueba corre en el proceso de Vitest; el servidor tiene su propio
  // entorno. AGENTE_VISITAS_TOKEN va vacío a propósito, igual que allá.
  process.env.VALIDADOR_TOKEN = TOKEN_VALIDADOR_ENV
  process.env.AGENTE_VISITAS_TOKEN = ""
})

afterAll(async () => {
  await base.auditoriaAgente.deleteMany({ where: { agente: { in: ["lisboa", "kioto", "estocolmo"] } } })
  await base.idempotenciaAgente.deleteMany({})
  await base.agenteCredencial.deleteMany({})
  await base.$disconnect()
})

describe("autenticación de agentes", () => {
  it("sin header y con token desconocido responde no autorizado", async () => {
    for (const request of [conToken(null), conToken("brj_lisboa_inventado")]) {
      const r = await autenticarAgente(request, { agente: "lisboa", permiso: "fichas:read" })
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.rechazo.status).toBe(401)
    }
  })

  it("acepta la credencial de la base y le sella el último uso", async () => {
    const token = await credencial("lisboa", ["fichas:read", "borradores:write"])
    const r = await autenticarAgente(conToken(token), { agente: "lisboa", permiso: "fichas:read" })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.agente.via).toBe("base")
    expect(r.agente.credencialId).toBeTruthy()

    // El sello va en segundo plano: se espera un instante antes de mirarlo.
    await new Promise((listo) => setTimeout(listo, 300))
    const guardada = await base.agenteCredencial.findUniqueOrThrow({ where: { id: r.agente.credencialId! } })
    expect(guardada.last_used_at).not.toBeNull()
  })

  it("rechaza la credencial apagada, la revocada y la vencida", async () => {
    const apagada = await credencial("lisboa", ["fichas:read"], { activo: false })
    const revocada = await credencial("lisboa", ["fichas:read"], { revocada_at: new Date() })
    const vencida = await credencial("lisboa", ["fichas:read"], { expira_at: new Date(Date.now() - 60_000) })
    for (const token of [apagada, revocada, vencida]) {
      const r = await autenticarAgente(conToken(token), { agente: "lisboa", permiso: "fichas:read" })
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.rechazo.status).toBe(401)
    }
  })

  it("un token de otro agente, o sin el scope, no alcanza (403)", async () => {
    const deKioto = await credencial("kioto", ["visitas:write"])
    const sinScope = await credencial("lisboa", ["fichas:read"])
    const ajeno = await autenticarAgente(conToken(deKioto), { agente: "lisboa", permiso: "fichas:read" })
    expect(ajeno.ok).toBe(false)
    if (!ajeno.ok) expect(ajeno.rechazo.status).toBe(403)
    const corto = await autenticarAgente(conToken(sinScope), { agente: "lisboa", permiso: "borradores:write" })
    expect(corto.ok).toBe(false)
    if (!corto.ok) expect(corto.rechazo.status).toBe(403)
  })

  it("Estocolmo sigue entrando con su variable de entorno, y Lisboa no tiene ese camino", async () => {
    const porVariable = await autenticarAgente(conToken(TOKEN_VALIDADOR_ENV), {
      agente: "estocolmo",
      permiso: "validaciones:write",
    })
    expect(porVariable.ok).toBe(true)
    if (porVariable.ok) {
      expect(porVariable.agente.via).toBe("env")
      expect(porVariable.agente.credencialId).toBeNull()
    }

    // Kioto tiene la variable vacía: se rechaza todo, como antes de PR2.
    const kiotoSinVariable = await autenticarAgente(conToken("cualquier-cosa"), {
      agente: "kioto",
      permiso: "visitas:write",
    })
    expect(kiotoSinVariable.ok).toBe(false)

    // Lisboa no tiene variable de transición, ni con el token del validador.
    const lisboaPorVariable = await autenticarAgente(conToken(TOKEN_VALIDADOR_ENV), {
      agente: "lisboa",
      permiso: "fichas:read",
    })
    expect(lisboaPorVariable.ok).toBe(false)
  })
})

describe("bitácora", () => {
  it("guarda el motivo del rechazo y nunca el token", async () => {
    const token = await credencial("lisboa", ["fichas:read"], { revocada_at: new Date() })
    await registrarAuditoria({
      agente: "lisboa",
      accion: "auth.rechazo",
      resultado: "rechazado",
      status_http: 401,
      detalle: { motivo: "credencial_revocada", permiso: "fichas:read" },
    })
    const entrada = await base.auditoriaAgente.findFirstOrThrow({
      where: { agente: "lisboa", accion: "auth.rechazo" },
      orderBy: { created_at: "desc" },
    })
    expect(entrada.resultado).toBe("rechazado")
    expect(JSON.stringify(entrada)).not.toContain(token)
    expect(JSON.stringify(entrada)).not.toContain(hashToken(token))
  })
})

describe("idempotencia de escrituras", () => {
  const contexto = (request_id: string, input: unknown) => ({
    request_id,
    agente: "lisboa" as const,
    accion: "borrador.crear",
    input,
  })

  it("el mismo request_id con el mismo cuerpo no vuelve a correr la acción", async () => {
    const id = `req-${randomUUID()}`
    const input = { texto: "Hola, Rosa", canal: "whatsapp" }
    const accion = vi.fn(async () => ({ status: 201, cuerpo: { borrador_id: "b1" } }))

    const primera = await conIdempotencia(contexto(id, input), accion)
    expect(primera).toMatchObject({ status: 201, duplicado: false })

    // Mismo cuerpo con las llaves al revés: sigue siendo el mismo cuerpo.
    const segunda = await conIdempotencia(contexto(id, { canal: "whatsapp", texto: "Hola, Rosa" }), accion)
    expect(segunda).toMatchObject({ status: 201, duplicado: true })
    expect(segunda.cuerpo).toEqual({ borrador_id: "b1" })
    expect(accion).toHaveBeenCalledTimes(1)
  })

  it("reusar el request_id con otro cuerpo es conflicto", async () => {
    const id = `req-${randomUUID()}`
    const accion = vi.fn(async () => ({ status: 201, cuerpo: { ok: true } }))
    await conIdempotencia(contexto(id, { texto: "uno" }), accion)
    await expect(conIdempotencia(contexto(id, { texto: "otro" }), accion)).rejects.toBeInstanceOf(
      ConflictoDeIdempotencia,
    )
    expect(accion).toHaveBeenCalledTimes(1)
  })

  it("un rechazo no se congela: se puede reintentar con la misma clave", async () => {
    const id = `req-${randomUUID()}`
    const input = { texto: "sin consentimiento todavía" }
    const rechazo = vi.fn(async () => ({ status: 422, cuerpo: { error: "sin_consentimiento" } }))
    const primera = await conIdempotencia(contexto(id, input), rechazo)
    expect(primera.status).toBe(422)
    // La llave es compuesta desde el PR B, así que findUnique ya no sirve con
    // solo el request_id.
    expect(await base.idempotenciaAgente.findFirst({ where: { request_id: id } })).toBeNull()

    const exito = vi.fn(async () => ({ status: 201, cuerpo: { borrador_id: "b2" } }))
    const segunda = await conIdempotencia(contexto(id, input), exito)
    expect(segunda).toMatchObject({ status: 201, duplicado: false })
    expect(exito).toHaveBeenCalledTimes(1)
  })

  // Lo que cambió en el PR B: la fila se reserva ANTES de correr la acción, así
  // que la acción corre UNA vez aunque lleguen diez peticiones juntas. Antes se
  // deduplicaba solo la respuesta y la acción corría tantas veces como
  // peticiones hubiera.
  it("diez llamadas a la vez corren la acción una sola vez", async () => {
    const id = `req-${randomUUID()}`
    const input = { texto: "carrera" }
    let corridas = 0
    const accion = async () => {
      corridas++
      // Un rato de trabajo, para que las otras lleguen mientras esta corre.
      await new Promise((listo) => setTimeout(listo, 150))
      return { status: 201, cuerpo: { borrador_id: "b3" } }
    }

    const resultados = await Promise.all(
      Array.from({ length: 10 }, () =>
        conIdempotencia(contexto(id, input), accion, { esperaMaximaMs: 4000, sondeoMs: 50 }),
      ),
    )

    expect(corridas).toBe(1)
    for (const r of resultados) {
      expect(r.status).toBe(201)
      expect(r.cuerpo).toEqual({ borrador_id: "b3" })
    }
    // Nueve recibieron lo guardado.
    expect(resultados.filter((r) => r.duplicado)).toHaveLength(9)
    expect(await base.idempotenciaAgente.count({ where: { request_id: id } })).toBe(1)
  })

  it("el mismo request_id con agentes distintos no se pisa", async () => {
    const id = `req-${randomUUID()}`
    const input = { texto: "compartido" }
    const deLisboa = await conIdempotencia(
      { request_id: id, agente: "lisboa", accion: "borrador.crear", input },
      async () => ({ status: 201, cuerpo: { quien: "lisboa" } }),
    )
    const deKioto = await conIdempotencia(
      { request_id: id, agente: "kioto", accion: "visita.resultado", input },
      async () => ({ status: 201, cuerpo: { quien: "kioto" } }),
    )
    expect(deLisboa.cuerpo).toEqual({ quien: "lisboa" })
    expect(deKioto.cuerpo).toEqual({ quien: "kioto" })
    expect(deKioto.duplicado).toBe(false)
    expect(await base.idempotenciaAgente.count({ where: { request_id: id } })).toBe(2)
  })

  it("una reserva vencida la toma una sola petición", async () => {
    const id = `req-${randomUUID()}`
    const input = { texto: "huérfana" }
    // Una reserva abandonada: la función murió antes de completarla.
    await base.idempotenciaAgente.create({
      data: {
        agente: "lisboa",
        request_id: id,
        accion: "borrador.crear",
        input_hash: hashDeEntrada(input),
        estado: "en_curso",
        created_at: new Date(Date.now() - 10 * 60_000),
      },
    })

    let corridas = 0
    const accion = async () => {
      corridas++
      await new Promise((listo) => setTimeout(listo, 100))
      return { status: 201, cuerpo: { borrador_id: "rescatado" } }
    }
    const resultados = await Promise.all([
      conIdempotencia(contexto(id, input), accion, { esperaMaximaMs: 3000, sondeoMs: 50 }),
      conIdempotencia(contexto(id, input), accion, { esperaMaximaMs: 3000, sondeoMs: 50 }),
    ])
    expect(corridas).toBe(1)
    for (const r of resultados) expect(r.cuerpo).toEqual({ borrador_id: "rescatado" })
  })

  it("una reserva vigente que no termina da IdempotenciaEnCurso", async () => {
    const id = `req-${randomUUID()}`
    const input = { texto: "atorada" }
    await base.idempotenciaAgente.create({
      data: {
        agente: "lisboa",
        request_id: id,
        accion: "borrador.crear",
        input_hash: hashDeEntrada(input),
        estado: "en_curso",
      },
    })
    // Espera corta para que la prueba no tarde los 5 s de verdad.
    await expect(
      conIdempotencia(contexto(id, input), async () => ({ status: 201, cuerpo: {} }), {
        esperaMaximaMs: 300,
        sondeoMs: 50,
      }),
    ).rejects.toBeInstanceOf(IdempotenciaEnCurso)
  })

  it("si la acción lanza, la reserva se libera y un reintento corre", async () => {
    const id = `req-${randomUUID()}`
    const input = { texto: "explota" }
    await expect(
      conIdempotencia(contexto(id, input), async () => {
        throw new Error("se cayó a media escritura")
      }),
    ).rejects.toThrow("se cayó a media escritura")
    expect(await base.idempotenciaAgente.findFirst({ where: { request_id: id } })).toBeNull()

    const segunda = await conIdempotencia(contexto(id, input), async () => ({
      status: 201,
      cuerpo: { borrador_id: "b4" },
    }))
    expect(segunda).toMatchObject({ status: 201, duplicado: false })
  })
})

describe("las rutas de Estocolmo no cambiaron de contrato", () => {
  it("sin token sigue siendo 401 con el mismo cuerpo de antes", async () => {
    const id = await nuevaValidacion()
    const r = await pedirPayload(id, null)
    expect(r.status).toBe(401)
    expect(await r.json()).toEqual({ error: "No autorizado" })
  })

  it("con la variable de entorno sigue entregando el payload", async () => {
    const id = await nuevaValidacion()
    const r = await pedirPayload(id, TOKEN_VALIDADOR_ENV)
    expect(r.status).toBe(200)
    expect(r.headers.get("X-Payload-Sha256")).toMatch(/^[0-9a-f]{64}$/)
  })

  it("también acepta una credencial de Estocolmo emitida en la base", async () => {
    const token = await credencial("estocolmo", ["validaciones:read", "validaciones:write"])
    const id = await nuevaValidacion()
    expect((await pedirPayload(id, token)).status).toBe(200)
  })

  it("el token de Lisboa no abre la puerta del validador", async () => {
    const token = await credencial("lisboa", ["pendientes:read", "fichas:read", "borradores:write"])
    const id = await nuevaValidacion()
    const r = await pedirPayload(id, token)
    expect(r.status).toBe(401)
    expect(await r.json()).toEqual({ error: "No autorizado" })
  })

  it("una credencial de Estocolmo sin el scope de lectura tampoco pasa", async () => {
    const token = await credencial("estocolmo", ["validaciones:write"])
    const id = await nuevaValidacion()
    expect((await pedirPayload(id, token)).status).toBe(401)
  })

  it("cada intento queda en la bitácora, con el recurso y sin el token", async () => {
    const token = await credencial("estocolmo", ["validaciones:read"])
    const id = await nuevaValidacion()
    expect((await pedirPayload(id, token)).status).toBe(200)
    await new Promise((listo) => setTimeout(listo, 500))
    const entrada = await base.auditoriaAgente.findFirstOrThrow({
      where: { agente: "estocolmo", recurso: `validacion:${id}` },
      orderBy: { created_at: "desc" },
    })
    expect(entrada.accion).toBe("validacion.payload")
    expect(entrada.resultado).toBe("ok")
    expect(JSON.stringify(entrada)).not.toContain(token)
  })
})

describe("las rutas de Kioto no cambiaron de contrato", () => {
  it("sin token y con la variable vacía sigue siendo 401", async () => {
    const r = await fetch(`${API}/api/agente/visitas/inexistente/resultado`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version: 1 }),
    })
    expect(r.status).toBe(401)
    expect(await r.json()).toEqual({ error: "No autorizado" })
  })

  it("con una credencial de Kioto ya pasa de la puerta (404 de la visita, no 401)", async () => {
    const token = await credencial("kioto", ["visitas:read", "visitas:write"])
    const r = await fetch(`${API}/api/agente/visitas/inexistente/resultado`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ version: 1 }),
    })
    expect(r.status).not.toBe(401)
  })
})
