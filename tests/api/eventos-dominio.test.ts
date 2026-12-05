// PR6 — La bandeja de salida de hechos de negocio y su procesador, contra la
// base real.
//
// Lo que se prueba aquí es el hueco que dejaba a Lisboa sin trabajo: nadie
// creaba la PRIMERA tarea de un cliente. Y las dos propiedades que hacen que
// esto sea una bandeja de salida y no un aviso más: el hito y su aviso viven o
// mueren juntos, y lo que todavía no se puede convertir en trabajo se queda
// pendiente en vez de enterrarse.
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"
import { randomUUID } from "node:crypto"
import { base } from "../support/base"
import { PUERTO_API } from "../support/vitest-servidor"

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../support/base")).base }))
import { otorgarConsentimiento } from "@/lib/agentes/consentimiento"
import { claveDeEvento, registrarEventoDominio } from "@/lib/agentes/eventos-dominio"
import { procesarEventosDeDominio } from "@/lib/agentes/procesar-eventos"
import { registrarDiagnostico } from "@/lib/comercial/events"
import { publicarValidacion } from "@/lib/validador/publicar"

const API = `http://127.0.0.1:${PUERTO_API}`
const SECRETO = "cron-de-pruebas"

async function lead() {
  return base.lead.create({
    data: {
      nombre: "Rosa de prueba",
      email: `eventos-${randomUUID()}@example.com`,
      industria: "servicios",
      tamano_empresa: "2_5",
      dolores_principales: ["ventas"],
      herramientas_actuales: ["whatsapp"],
      presupuesto: "no_se",
      urgencia: "explorando",
      nombre_negocio: "Panadería La Espiga",
    },
  })
}

async function contactoDe(leadId: string, extra: Record<string, unknown> = {}) {
  return base.contactoComercial.create({
    data: {
      nombre: "Rosa de prueba",
      negocio: `Panadería ${randomUUID().slice(0, 6)}`,
      origen: "prueba",
      etapa: "diagnostico_completo",
      lead_id: leadId,
      zona_horaria: "America/Mexico_City",
      ...extra,
    },
  })
}

/** Un lead con contacto y permiso de correo: el caso que sí genera tarea. */
async function clienteCompleto() {
  const l = await lead()
  const c = await contactoDe(l.id)
  await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "admin" })
  return { lead: l, contacto: c }
}

async function sembrarEvento(tipo: "diagnostico.completado" | "validacion.publicada", leadId: string) {
  await base.$transaction((tx) =>
    registrarEventoDominio(tx, {
      tipo,
      clave: claveDeEvento(tipo, tipo === "validacion.publicada" ? randomUUID() : leadId),
      payload: { lead_id: leadId },
    }),
  )
}

// Las corridas dejan filas pendientes que se procesarían en la prueba
// siguiente, así que se limpia ANTES de cada caso y no después.
beforeEach(async () => {
  await base.eventoDominio.deleteMany({})
})

afterAll(async () => {
  await base.eventoDominio.deleteMany({})
  await base.$disconnect()
})

describe("la bandeja de salida", () => {
  it("el aviso vive o muere con el hecho: si la transacción falla, no queda fila", async () => {
    const clave = claveDeEvento("diagnostico.completado", randomUUID())
    await expect(
      base.$transaction(async (tx) => {
        await registrarEventoDominio(tx, { tipo: "diagnostico.completado", clave, payload: { lead_id: "x" } })
        throw new Error("el hecho de negocio falló")
      }),
    ).rejects.toThrow("el hecho de negocio falló")

    expect(await base.eventoDominio.findUnique({ where: { clave } })).toBeNull()
  })

  it("registrar el mismo hito dos veces deja una sola fila", async () => {
    const clave = claveDeEvento("diagnostico.completado", randomUUID())
    const primera = await base.$transaction((tx) =>
      registrarEventoDominio(tx, { tipo: "diagnostico.completado", clave, payload: { lead_id: "x" } }),
    )
    const segunda = await base.$transaction((tx) =>
      registrarEventoDominio(tx, { tipo: "diagnostico.completado", clave, payload: { lead_id: "x" } }),
    )
    expect(primera).toBe(true)
    expect(segunda).toBe(false)
    expect(await base.eventoDominio.count({ where: { clave } })).toBe(1)
  })
})

describe("de dónde salen los avisos", () => {
  it("el diagnóstico deja su aviso aunque el lead no tenga contacto todavía", async () => {
    // Es el caso de los leads que llegaron por el wizard sin pasar por el
    // panel. Si el aviso se escribiera después del corte por falta de
    // contacto, ese cliente no tendría seguimiento nunca.
    const l = await lead()
    await registrarDiagnostico(l.id)

    const evento = await base.eventoDominio.findUniqueOrThrow({
      where: { clave: claveDeEvento("diagnostico.completado", l.id) },
    })
    expect(evento.procesado_at).toBeNull()
    expect(await base.eventoComercial.count({ where: { request_id: `diagnostico:${l.id}` } })).toBe(0)
  })

  it("el diagnóstico de un lead con contacto deja el aviso y el hito comercial", async () => {
    const { lead: l, contacto } = await clienteCompleto()
    await registrarDiagnostico(l.id)

    expect(
      await base.eventoDominio.count({ where: { clave: claveDeEvento("diagnostico.completado", l.id) } }),
    ).toBe(1)
    expect(await base.eventoComercial.count({ where: { contacto_id: contacto.id, tipo: "diagnostico" } })).toBe(1)
  })

  it("publicar a mano una validación deja su aviso", async () => {
    const { lead: l } = await clienteCompleto()
    const v = await base.validacion.create({
      data: {
        lead_id: l.id,
        version_catalogo: 4,
        enviado: { id: "x" },
        estado: "recibida",
        resultado: {
          version: 1,
          veredicto: "confirmado",
          validadoAt: "2026-12-04T10:00:00Z",
          componentes: [
            {
              componente: "sin_presencia_digital",
              estado: "sano",
              fuerza: null,
              accionSugerida: "Sin acción.",
              evidenciaExterna: { tono: "good", estado: "sano", productores: [], criteriosDescartados: [] },
              evidenciaInterna: { presente: false },
              correlacionadoCon: [],
              discrepanciaDeGrado: null,
            },
          ],
          descartados: [],
          versionCatalogo: 4,
        },
      },
    })

    const r = await publicarValidacion(v.id, "se ve bien")
    expect(r).toEqual({ ok: true })
    const evento = await base.eventoDominio.findUniqueOrThrow({
      where: { clave: claveDeEvento("validacion.publicada", v.id) },
    })
    expect((evento.payload as { lead_id: string }).lead_id).toBe(l.id)
  })
})

describe("el procesador", () => {
  it("convierte el aviso en una tarea que vence a las 10 de la mañana del día siguiente", async () => {
    const { lead: l, contacto } = await clienteCompleto()
    await sembrarEvento("diagnostico.completado", l.id)

    const r = await procesarEventosDeDominio()
    expect(r.tareas_creadas).toBe(1)

    const tarea = await base.tareaSeguimiento.findFirstOrThrow({ where: { contacto_id: contacto.id } })
    expect(tarea.tipo).toBe("post_diagnostico")
    expect(tarea.estado).toBe("pendiente")
    expect(tarea.creada_por).toBe("sistema")
    expect(tarea.origen_evento).toBe(`diagnostico:${l.id}`)
    const hora = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Mexico_City",
      hour: "2-digit",
      hour12: false,
    }).format(tarea.vence_at)
    expect(Number(hora)).toBe(10)

    // Y el evento queda procesado: no se vuelve a mirar.
    const evento = await base.eventoDominio.findFirstOrThrow({ where: {} })
    expect(evento.procesado_at).not.toBeNull()
  })

  it("los dos hitos del mismo arranque dejan UNA tarea, no dos", async () => {
    // El diagnóstico completo y la validación publicada son el mismo arranque
    // visto dos veces. Comparten la llave `diagnostico:<leadId>`.
    const { lead: l, contacto } = await clienteCompleto()
    await sembrarEvento("diagnostico.completado", l.id)
    await sembrarEvento("validacion.publicada", l.id)

    const r = await procesarEventosDeDominio()
    expect(r.tareas_creadas).toBe(1)
    expect(r.ya_existian).toBe(1)
    expect(await base.tareaSeguimiento.count({ where: { contacto_id: contacto.id } })).toBe(1)
  })

  it("volver a correrlo no duplica nada", async () => {
    const { lead: l, contacto } = await clienteCompleto()
    await sembrarEvento("diagnostico.completado", l.id)

    await procesarEventosDeDominio()
    const segunda = await procesarEventosDeDominio()
    expect(segunda.revisados).toBe(0)
    expect(await base.tareaSeguimiento.count({ where: { contacto_id: contacto.id } })).toBe(1)
  })

  it("sin contacto se queda pendiente, con el porqué anotado", async () => {
    const l = await lead()
    await sembrarEvento("diagnostico.completado", l.id)

    const r = await procesarEventosDeDominio()
    expect(r.pendientes).toBe(1)
    expect(r.tareas_creadas).toBe(0)

    const evento = await base.eventoDominio.findFirstOrThrow({ where: {} })
    expect(evento.procesado_at).toBeNull()
    expect(evento.intentos).toBe(1)
    expect(evento.error).toMatch(/ContactoComercial/)
  })

  it("sin permiso deja una señal, sigue pendiente, y al dar el permiso crea la tarea", async () => {
    const l = await lead()
    const c = await contactoDe(l.id)
    await sembrarEvento("diagnostico.completado", l.id)

    const primera = await procesarEventosDeDominio()
    expect(primera.senales).toBe(1)
    expect(await base.tareaSeguimiento.count({ where: { contacto_id: c.id } })).toBe(0)

    const senales = await base.senalAgente.findMany({ where: { contacto_id: c.id } })
    expect(senales).toHaveLength(1)
    expect(senales[0].tipo).toBe("sin_consentimiento")

    // Correrlo otra vez no apila avisos en la bandeja del dueño…
    await procesarEventosDeDominio()
    expect(await base.senalAgente.count({ where: { contacto_id: c.id } })).toBe(1)

    // …y el evento NO se enterró: en cuanto hay permiso, hay tarea.
    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "admin" })
    const tercera = await procesarEventosDeDominio()
    expect(tercera.tareas_creadas).toBe(1)
    expect(await base.tareaSeguimiento.count({ where: { contacto_id: c.id } })).toBe(1)
  })

  it("un contacto cerrado se descarta y no vuelve a mirarse", async () => {
    const l = await lead()
    const c = await contactoDe(l.id, { etapa: "cerrado" })
    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "admin" })
    await sembrarEvento("diagnostico.completado", l.id)

    const r = await procesarEventosDeDominio()
    expect(r.descartados).toBe(1)
    expect(await base.tareaSeguimiento.count({ where: { contacto_id: c.id } })).toBe(0)
    const evento = await base.eventoDominio.findFirstOrThrow({ where: {} })
    expect(evento.procesado_at).not.toBeNull()
    expect(evento.error).toMatch(/cerrado/)
  })

  it("un aviso sin lead_id se descarta en vez de reintentarse para siempre", async () => {
    await base.eventoDominio.create({
      data: { tipo: "diagnostico.completado", clave: `roto:${randomUUID()}`, payload: {} },
    })
    const r = await procesarEventosDeDominio()
    expect(r.descartados).toBe(1)
    const evento = await base.eventoDominio.findFirstOrThrow({ where: {} })
    expect(evento.procesado_at).not.toBeNull()
  })
})

describe("el cron", () => {
  const correr = (token: string | null = SECRETO) =>
    fetch(`${API}/api/cron/purge-agentes`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })

  it("sin secreto no procesa nada", async () => {
    const { lead: l, contacto } = await clienteCompleto()
    await sembrarEvento("diagnostico.completado", l.id)

    expect((await correr(null)).status).toBe(401)
    expect((await correr("otro-secreto")).status).toBe(401)
    expect(await base.tareaSeguimiento.count({ where: { contacto_id: contacto.id } })).toBe(0)
  })

  it("con el secreto correcto crea el trabajo del día", async () => {
    const { lead: l, contacto } = await clienteCompleto()
    await sembrarEvento("diagnostico.completado", l.id)

    const r = await correr()
    expect(r.status).toBe(200)
    const cuerpo = await r.json()
    expect(cuerpo.eventos.tareas_creadas).toBeGreaterThanOrEqual(1)
    expect(await base.tareaSeguimiento.count({ where: { contacto_id: contacto.id } })).toBe(1)
  })
})
