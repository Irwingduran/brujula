// Lisboa (PR4) contra las rutas reales y la base real: las cuatro rutas de
// /api/agentes/v1, el interruptor, la minimización de la ficha y —lo que más
// importa— que un bloque rechazado deje la señal y no deje borrador.
//
// La regla que se prueba una y otra vez aquí: NADA SE ENVÍA. Lo único que
// escribe Lisboa son borradores en `pendiente` y señales.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { randomUUID } from "node:crypto"
import { base } from "../support/base"
import { PUERTO_API } from "../support/vitest-servidor"

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../support/base")).base }))
import { otorgarConsentimiento } from "@/lib/agentes/consentimiento"
import { generarToken, hashToken, prefijoDeToken } from "@/lib/agentes/core/tokens"
import { PERMISOS_POR_AGENTE } from "@/lib/agentes/core/permisos"
import { fijarAjuste, LISBOA_ACTIVA } from "@/lib/ajustes"

const API = `http://127.0.0.1:${PUERTO_API}`

let completo = ""
let soloLectura = ""
let sinTareas = ""
let deKioto = ""

async function credencial(agente: string, permisos: string[]) {
  const token = generarToken(agente as "lisboa")
  const fila = await base.agenteCredencial.create({
    data: {
      agente,
      nombre: `${agente} lisboa-test ${randomUUID().slice(0, 8)}`,
      token_hash: hashToken(token),
      prefijo: prefijoDeToken(token),
      permisos,
    },
    select: { id: true },
  })
  return { token, id: fila.id }
}

const ayer = () => new Date(Date.now() - 24 * 60 * 60 * 1000)

async function contacto(extra: Record<string, unknown> = {}) {
  return base.contactoComercial.create({
    data: {
      nombre: "Rosa de prueba",
      negocio: `Panadería ${randomUUID().slice(0, 6)}`,
      origen: "prueba",
      etapa: "diagnostico_completo",
      email: `lisboa-${randomUUID()}@example.com`,
      telefono: "8112345678",
      zona_horaria: "America/Mexico_City",
      ...extra,
    },
  })
}

async function tarea(contactoId: string, extra: Record<string, unknown> = {}) {
  return base.tareaSeguimiento.create({
    data: {
      contacto_id: contactoId,
      tipo: "post_diagnostico",
      vence_at: ayer(),
      motivo: "Primer contacto después del diagnóstico",
      creada_por: "sistema",
      origen_evento: `prueba:${randomUUID()}`,
      ...extra,
    },
  })
}

/** Un bloque válido: correo con asunto, resultado borrador_listo. */
function bloque(t: { id: string; contacto_id: string }, extra: Record<string, unknown> = {}) {
  return {
    request_id: `lisboa-2026-12-03-${t.id}`,
    tarea_id: t.id,
    cliente_id: t.contacto_id,
    borrador: {
      canal: "email",
      asunto: "Sobre lo que vimos del mostrador",
      texto: "Buenos días, Rosa. Quedé con la nota de que el mostrador tarda. ¿Le late que lo veamos?",
      motivo: "Primer seguimiento después del diagnóstico",
    },
    completar: { resultado: "borrador_listo" },
    ...extra,
  }
}

function enviar(ruta: string, token: string, cuerpo: unknown) {
  return fetch(`${API}${ruta}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(cuerpo),
  })
}

const leer = (ruta: string, token: string | null) =>
  fetch(`${API}${ruta}`, { headers: token ? { authorization: `Bearer ${token}` } : {} })

beforeAll(async () => {
  // Nace apagada a propósito; para probar las rutas hay que prenderla.
  await fijarAjuste(LISBOA_ACTIVA, "1")
  completo = (await credencial("lisboa", [...PERMISOS_POR_AGENTE.lisboa])).token
  soloLectura = (await credencial("lisboa", ["pendientes:read", "fichas:read"])).token
  sinTareas = (await credencial("lisboa", ["borradores:write"])).token
  deKioto = (await credencial("kioto", ["visitas:read", "visitas:write"])).token
})

afterAll(async () => {
  await fijarAjuste(LISBOA_ACTIVA, "0")
  await base.auditoriaAgente.deleteMany({ where: { agente: "lisboa" } })
  await base.idempotenciaAgente.deleteMany({})
  await base.agenteCredencial.deleteMany({})
  await base.$disconnect()
})

describe("quién puede entrar", () => {
  it("sin token o con uno inventado es 401", async () => {
    for (const token of [null, "brj_lisboa_inventado"]) {
      const r = await leer("/api/agentes/v1/pendientes", token)
      expect(r.status).toBe(401)
    }
  })

  it("el token de Kioto no abre las rutas de Lisboa", async () => {
    // 403 y no 401: la credencial es buena, lo que no le corresponde es la
    // ruta. Es el comportamiento del núcleo (PR2) y aquí solo se confirma.
    const r = await leer("/api/agentes/v1/pendientes", deKioto)
    expect(r.status).toBe(403)
  })

  it("un token de Lisboa sin el scope de la ruta es 403", async () => {
    const r = await enviar("/api/agentes/v1/borradores", soloLectura, {})
    expect(r.status).toBe(403)
    expect((await r.json()).error.codigo).toBe("sin_permiso")
  })

  it("el bloque exige tareas:write además de borradores:write", async () => {
    // El bloque cierra la tarea, así que una credencial a medias se para aquí
    // y no a medio camino.
    const c = await contacto()
    const t = await tarea(c.id)
    const r = await enviar("/api/agentes/v1/borradores", sinTareas, bloque(t))
    expect(r.status).toBe(403)
    const cuerpo = await r.json()
    expect(cuerpo.error.detalle.codigo).toBe("falta_tareas_write")
    expect(await base.borrador.count({ where: { tarea_id: t.id } })).toBe(0)
  })
})

describe("el interruptor", () => {
  it("apagada, las cuatro rutas responden 503 y no escriben nada", async () => {
    const c = await contacto()
    const t = await tarea(c.id)
    await fijarAjuste(LISBOA_ACTIVA, "0")
    try {
      const respuestas = await Promise.all([
        leer("/api/agentes/v1/pendientes", completo),
        leer(`/api/agentes/v1/clientes/${c.id}/ficha`, completo),
        enviar("/api/agentes/v1/borradores", completo, bloque(t)),
        enviar(`/api/agentes/v1/tareas/${t.id}/completar`, completo, {
          request_id: `lisboa-apagada-${t.id}`,
          resultado: "sin_accion",
        }),
      ])
      for (const r of respuestas) {
        expect(r.status).toBe(503)
        expect((await r.json()).error.codigo).toBe("lisboa_apagada")
      }
      const sigue = await base.tareaSeguimiento.findUniqueOrThrow({ where: { id: t.id } })
      expect(sigue.estado).toBe("pendiente")
      expect(await base.borrador.count({ where: { contacto_id: c.id } })).toBe(0)
    } finally {
      await fijarAjuste(LISBOA_ACTIVA, "1")
    }
  })
})

describe("GET /pendientes", () => {
  it("trae la tarea vencida, con sus canales, y deja fuera al cerrado", async () => {
    const activo = await contacto()
    const cerrado = await contacto({ etapa: "cerrado" })
    await otorgarConsentimiento({ contacto_id: activo.id, canal: "email", fuente: "admin" })
    const mia = await tarea(activo.id)
    const ajena = await tarea(cerrado.id)

    const r = await leer("/api/agentes/v1/pendientes", completo)
    expect(r.status).toBe(200)
    const cuerpo = await r.json()
    const ids = cuerpo.tareas.map((t: { tarea_id: string }) => t.tarea_id)
    expect(ids).toContain(mia.id)
    // Una baja deja al contacto en `declinado`, y las etapas inactivas no salen.
    expect(ids).not.toContain(ajena.id)

    const fila = cuerpo.tareas.find((t: { tarea_id: string }) => t.tarea_id === mia.id)
    expect(fila.canales_permitidos).toEqual(["email"])
    expect(fila.negocio).toBe(activo.negocio)
  })

  it("no trae lo que todavía no vence", async () => {
    const c = await contacto()
    const futura = await tarea(c.id, { vence_at: new Date(Date.now() + 30 * 86_400_000) })
    const r = await leer("/api/agentes/v1/pendientes", completo)
    const ids = (await r.json()).tareas.map((t: { tarea_id: string }) => t.tarea_id)
    expect(ids).not.toContain(futura.id)
  })

  it("rechaza los parámetros que no se entienden", async () => {
    for (const query of ["?hasta=ayer", "?limite=0", "?limite=500", "?limite=1.5"]) {
      const r = await leer(`/api/agentes/v1/pendientes${query}`, completo)
      expect(r.status).toBe(422)
    }
  })
})

describe("GET /clientes/{id}/ficha", () => {
  it("de un cliente que no existe es 404", async () => {
    const r = await leer(`/api/agentes/v1/clientes/${randomUUID()}/ficha`, completo)
    expect(r.status).toBe(404)
  })

  it("nunca manda el correo ni el teléfono, ni como clave ni como valor", async () => {
    const c = await contacto({ email: "rosa.minimizacion@example.com", telefono: "8187654321" })
    const r = await leer(`/api/agentes/v1/clientes/${c.id}/ficha`, completo)
    expect(r.status).toBe(200)

    // Se revisa el texto completo de la respuesta: que falte la clave no basta
    // si el dato se cuela dentro del historial o de una nota.
    const crudo = await r.text()
    expect(crudo).not.toContain("rosa.minimizacion@example.com")
    expect(crudo).not.toContain("8187654321")
    // `email` sí aparece, pero solo como nombre de canal en el consentimiento:
    // «hay permiso de correo» no es «este es su correo».
    for (const clave of ["telefono", "score", "segmento", "notas"]) {
      expect(crudo).not.toContain(`"${clave}"`)
    }
    const ficha = JSON.parse(crudo)
    expect(ficha.negocio).toBe(c.negocio)
    expect(ficha.consentimiento.email).toEqual({
      vigente: false,
      otorgado_at: null,
      fuente: null,
    })
  })
})

describe("POST /borradores · el camino bueno", () => {
  it("deja el borrador en pendiente, cierra la tarea y no envía nada", async () => {
    const c = await contacto()
    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "admin" })
    const t = await tarea(c.id)

    const r = await enviar("/api/agentes/v1/borradores", completo, {
      ...bloque(t),
      senales: [{ tipo: "dato_faltante", detalle: "La ficha no dice quién firma." }],
      completar: {
        resultado: "borrador_listo",
        siguiente_tarea: { tipo: "sin_respuesta", en_dias: 3, motivo: "Si no contesta, insistir una vez" },
      },
    })
    expect(r.status).toBe(201)
    const cuerpo = await r.json()
    expect(cuerpo.estado).toBe("pendiente")
    expect(cuerpo.tarea_estado).toBe("completada")
    expect(cuerpo.senales_guardadas).toBe(1)

    const borrador = await base.borrador.findUniqueOrThrow({ where: { id: cuerpo.borrador_id } })
    expect(borrador.estado).toBe("pendiente")
    expect(borrador.autor_agente).toBe("lisboa")
    // Aprobar no es enviar, y Lisboa ni aprueba.
    expect(borrador.enviado_at).toBeNull()
    expect(borrador.aprobado_at).toBeNull()

    // La siguiente tarea NO se crea con borrador_listo: el mensaje aún no sale.
    expect(cuerpo.siguiente_tarea_id).toBeNull()
    expect(cuerpo.siguiente_tarea_propuesta.tipo).toBe("sin_respuesta")
    expect(cuerpo.siguiente_tarea_propuesta.motivo_no_aplicada).toMatch(/confirme que mandó/)
    expect(await base.tareaSeguimiento.count({ where: { contacto_id: c.id } })).toBe(1)

    // Y la etapa del contacto queda donde estaba: moverla es del dueño.
    const despues = await base.contactoComercial.findUniqueOrThrow({ where: { id: c.id } })
    expect(despues.etapa).toBe("diagnostico_completo")

    const evento = await base.eventoComercial.findUniqueOrThrow({
      where: { request_id: `lisboa:bloque:${bloque(t).request_id}` },
    })
    expect(evento.autor_id).toBe("lisboa")
    // El texto del mensaje no se duplica en el historial.
    expect(evento.nota).not.toContain(bloque(t).borrador.texto)
  })

  it("el mismo request_id devuelve el mismo borrador y no crea otro", async () => {
    const c = await contacto()
    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "admin" })
    const t = await tarea(c.id)
    const cuerpo = bloque(t)

    const primera = await enviar("/api/agentes/v1/borradores", completo, cuerpo)
    const segunda = await enviar("/api/agentes/v1/borradores", completo, cuerpo)
    expect(primera.status).toBe(201)
    expect(segunda.status).toBe(201)
    const a = await primera.json()
    const b = await segunda.json()
    expect(b.borrador_id).toBe(a.borrador_id)
    expect(await base.borrador.count({ where: { contacto_id: c.id } })).toBe(1)
  })

  it("reusar el request_id con otro cuerpo es 409", async () => {
    const c = await contacto()
    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "admin" })
    const t = await tarea(c.id)
    await enviar("/api/agentes/v1/borradores", completo, bloque(t))

    const otro = bloque(t)
    otro.borrador.texto = "Otro texto para la misma clave"
    const r = await enviar("/api/agentes/v1/borradores", completo, otro)
    expect(r.status).toBe(409)
  })

  it("también acepta WhatsApp, sin asunto", async () => {
    const c = await contacto()
    await otorgarConsentimiento({ contacto_id: c.id, canal: "whatsapp", fuente: "wizard" })
    const t = await tarea(c.id)
    const r = await enviar("/api/agentes/v1/borradores", completo, {
      ...bloque(t),
      borrador: {
        canal: "whatsapp",
        texto: "Buenos días, Rosa. ¿Le late que veamos lo del mostrador esta semana?",
        motivo: "Primer seguimiento",
      },
    })
    expect(r.status).toBe(201)
  })
})

describe("POST /borradores · lo que no deja pasar", () => {
  it("una tarea de otro cliente es 404, no «existe pero no es tuya»", async () => {
    const mio = await contacto()
    const ajeno = await contacto()
    await otorgarConsentimiento({ contacto_id: mio.id, canal: "email", fuente: "admin" })
    const t = await tarea(ajeno.id)

    const r = await enviar("/api/agentes/v1/borradores", completo, {
      ...bloque(t),
      cliente_id: mio.id,
    })
    expect(r.status).toBe(404)
    expect(await base.borrador.count({ where: { tarea_id: t.id } })).toBe(0)
  })

  it("una tarea ya cerrada es 409", async () => {
    const c = await contacto()
    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "admin" })
    const t = await tarea(c.id, { estado: "completada", resultado: "sin_accion" })
    const r = await enviar("/api/agentes/v1/borradores", completo, bloque(t))
    expect(r.status).toBe(409)
  })

  it("sin consentimiento: 422, una señal y ningún borrador; repetido sigue habiendo una", async () => {
    const c = await contacto()
    const t = await tarea(c.id)
    const cuerpo = bloque(t)

    const primera = await enviar("/api/agentes/v1/borradores", completo, cuerpo)
    expect(primera.status).toBe(422)
    expect((await primera.json()).error.detalle.codigo).toBe("sin_consentimiento")

    // La señal se crea FUERA de la transacción: si se creara dentro, el 422
    // revertiría justo el aviso que el dueño necesita ver.
    const senales = await base.senalAgente.findMany({ where: { contacto_id: c.id } })
    expect(senales).toHaveLength(1)
    expect(senales[0].tipo).toBe("sin_consentimiento")
    expect(await base.borrador.count({ where: { contacto_id: c.id } })).toBe(0)
    const sigue = await base.tareaSeguimiento.findUniqueOrThrow({ where: { id: t.id } })
    expect(sigue.estado).toBe("pendiente")

    // Reintentar no apila avisos en la bandeja del dueño.
    const segunda = await enviar("/api/agentes/v1/borradores", completo, cuerpo)
    expect(segunda.status).toBe(422)
    expect(await base.senalAgente.count({ where: { contacto_id: c.id } })).toBe(1)

    // Y cuando el dueño registra el permiso, el MISMO request_id funciona: el
    // 4xx liberó la reserva de idempotencia.
    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "admin" })
    const tercera = await enviar("/api/agentes/v1/borradores", completo, cuerpo)
    expect(tercera.status).toBe(201)
    expect(await base.borrador.count({ where: { contacto_id: c.id } })).toBe(1)
  })

  it("con el tope alcanzado: 422 y una señal en_riesgo", async () => {
    const c = await contacto()
    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "admin" })
    for (let i = 0; i < 3; i++) {
      await base.borrador.create({
        data: {
          contacto_id: c.id,
          canal: "email",
          texto: `Mensaje ${i}`,
          motivo: "sembrado",
          estado: "enviado",
          enviado_at: new Date(),
          autor_agente: "admin",
        },
      })
    }
    const t = await tarea(c.id)
    const r = await enviar("/api/agentes/v1/borradores", completo, bloque(t))
    expect(r.status).toBe(422)
    expect((await r.json()).error.detalle.codigo).toBe("tope_alcanzado")
    const senales = await base.senalAgente.findMany({ where: { contacto_id: c.id } })
    expect(senales.map((s) => s.tipo)).toEqual(["en_riesgo"])
  })

  it("con un borrador vivo para esa tarea y canal: 409 borrador_duplicado", async () => {
    const c = await contacto()
    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "admin" })
    const t = await tarea(c.id)
    await base.borrador.create({
      data: {
        contacto_id: c.id,
        tarea_id: t.id,
        canal: "email",
        asunto: "Ya propuesto",
        texto: "Un borrador que el dueño todavía no revisó",
        motivo: "sembrado",
        autor_agente: "lisboa",
      },
    })
    const r = await enviar("/api/agentes/v1/borradores", completo, bloque(t))
    expect(r.status).toBe(409)
    expect((await r.json()).error.detalle.codigo).toBe("borrador_duplicado")
    expect(await base.borrador.count({ where: { tarea_id: t.id } })).toBe(1)
  })

  it("sin con qué mandarlo: 422, y el dato no se devuelve", async () => {
    const c = await contacto({ telefono: null })
    await otorgarConsentimiento({ contacto_id: c.id, canal: "whatsapp", fuente: "admin" })
    const t = await tarea(c.id)
    const r = await enviar("/api/agentes/v1/borradores", completo, {
      ...bloque(t),
      borrador: { canal: "whatsapp", texto: "Buenos días, Rosa.", motivo: "Primer seguimiento" },
    })
    expect(r.status).toBe(422)
    const cuerpo = await r.json()
    expect(cuerpo.error.detalle.codigo).toBe("sin_dato_de_envio")
    expect(JSON.stringify(cuerpo)).not.toContain(c.email)
  })

  it("un precio o un enlace en el texto: 422 contenido_no_permitido", async () => {
    const c = await contacto()
    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "admin" })
    const t = await tarea(c.id)

    for (const texto of [
      "Le dejo el módulo en $5,000 MXN, con descuento.",
      "Mire el ejemplo en https://brujula.mx/ejemplo",
    ]) {
      const r = await enviar("/api/agentes/v1/borradores", completo, {
        ...bloque(t),
        borrador: { ...bloque(t).borrador, texto },
      })
      expect(r.status).toBe(422)
      expect((await r.json()).error.detalle.codigo).toBe("contenido_no_permitido")
    }
    expect(await base.borrador.count({ where: { contacto_id: c.id } })).toBe(0)
  })

  it("rechaza lo que el contrato no permite", async () => {
    const c = await contacto()
    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "admin" })
    const t = await tarea(c.id)
    const bueno = bloque(t)

    const malos: Record<string, unknown>[] = [
      // borrador_listo sin borrador, y al revés.
      { ...bueno, borrador: null },
      { ...bueno, completar: { resultado: "sin_accion" } },
      // Falta la clave borrador, que es obligatoria aunque el valor sea null.
      (() => {
        const sin = { ...bueno } as Record<string, unknown>
        delete sin.borrador
        return sin
      })(),
      // Un campo que no existe en el contrato.
      { ...bueno, enviar_ahora: true },
      // Correo sin asunto y WhatsApp con asunto.
      { ...bueno, borrador: { ...bueno.borrador, asunto: undefined } },
      { ...bueno, borrador: { ...bueno.borrador, canal: "whatsapp" } },
      // Un resultado y un tipo de señal que no están en la lista.
      { ...bueno, completar: { resultado: "enviado" } },
      { ...bueno, senales: [{ tipo: "inventada", detalle: "x" }] },
      // Los ids del entrenamiento no son de un cliente real.
      { ...bueno, tarea_id: "EJEMPLO-T1" },
    ]

    for (const malo of malos) {
      const r = await enviar("/api/agentes/v1/borradores", completo, malo)
      expect(r.status, JSON.stringify(malo).slice(0, 80)).toBe(422)
      expect((await r.json()).error.codigo).toBe("validacion")
    }
    expect(await base.borrador.count({ where: { contacto_id: c.id } })).toBe(0)
  })
})

describe("POST /tareas/{id}/completar", () => {
  it("sin_accion cierra la tarea y deja la siguiente, con hora de oficina", async () => {
    const c = await contacto({ zona_horaria: "America/Tijuana" })
    const t = await tarea(c.id)

    const r = await enviar(`/api/agentes/v1/tareas/${t.id}/completar`, completo, {
      request_id: `lisboa-2026-12-03-${t.id}-completar`,
      resultado: "sin_accion",
      siguiente_tarea: { tipo: "reactivacion", en_dias: 30, motivo: "Volver a buscarla en un mes" },
    })
    expect(r.status).toBe(200)
    const cuerpo = await r.json()
    expect(cuerpo.tarea_estado).toBe("completada")
    expect(cuerpo.siguiente_tarea_id).toBeTruthy()

    const siguiente = await base.tareaSeguimiento.findUniqueOrThrow({
      where: { id: cuerpo.siguiente_tarea_id },
    })
    expect(siguiente.creada_por).toBe("agente:lisboa")
    expect(siguiente.tarea_padre_id).toBe(t.id)
    // Las 10:00 en la zona del contacto, no a las 4 de la mañana de su hora.
    const hora = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Tijuana",
      hour: "2-digit",
      hour12: false,
    }).format(siguiente.vence_at)
    expect(Number(hora)).toBe(10)
  })

  it("requiere_humano deja la señal aunque Lisboa no la mande", async () => {
    const c = await contacto()
    const t = await tarea(c.id)
    const r = await enviar(`/api/agentes/v1/tareas/${t.id}/completar`, completo, {
      request_id: `lisboa-humano-${t.id}`,
      resultado: "requiere_humano",
    })
    expect(r.status).toBe(200)
    const senales = await base.senalAgente.findMany({ where: { contacto_id: c.id } })
    expect(senales.map((s) => s.tipo)).toEqual(["requiere_humano"])
  })

  it("borrador_listo por aquí es 422: este camino no crea mensajes", async () => {
    const c = await contacto()
    const t = await tarea(c.id)
    const r = await enviar(`/api/agentes/v1/tareas/${t.id}/completar`, completo, {
      request_id: `lisboa-mal-${t.id}`,
      resultado: "borrador_listo",
    })
    expect(r.status).toBe(422)
    expect((await r.json()).error.detalle.codigo).toBe("resultado_no_aplicable")
    const sigue = await base.tareaSeguimiento.findUniqueOrThrow({ where: { id: t.id } })
    expect(sigue.estado).toBe("pendiente")
  })

  it("una tarea que no existe es 404, y repetir la clave no vuelve a cerrar", async () => {
    const falsa = await enviar(`/api/agentes/v1/tareas/${randomUUID()}/completar`, completo, {
      request_id: `lisboa-fantasma-${randomUUID()}`,
      resultado: "sin_accion",
    })
    expect(falsa.status).toBe(404)

    const c = await contacto()
    const t = await tarea(c.id)
    const cuerpo = { request_id: `lisboa-rep-${t.id}`, resultado: "cliente_respondio" }
    const primera = await enviar(`/api/agentes/v1/tareas/${t.id}/completar`, completo, cuerpo)
    const segunda = await enviar(`/api/agentes/v1/tareas/${t.id}/completar`, completo, cuerpo)
    expect(primera.status).toBe(200)
    expect(segunda.status).toBe(200)
    expect((await segunda.json()).tarea_id).toBe(t.id)
    expect(await base.eventoComercial.count({ where: { contacto_id: c.id, autor_id: "lisboa" } })).toBe(1)
  })
})

describe("el rastro", () => {
  // La bitácora se escribe con after(), así que se espera a que aparezca en vez
  // de contar filas en el momento.
  // Y se espera por la entrada que se busca, no por la primera que caiga: la
  // del cupo degradado (sin Upstash en pruebas) llega antes.
  async function esperarBitacora(credencialId: string, accion: string) {
    for (let i = 0; i < 40; i++) {
      const fila = await base.auditoriaAgente.findFirst({
        where: { credencial_id: credencialId, accion },
      })
      if (fila) return fila
      await new Promise((r) => setTimeout(r, 100))
    }
    return null
  }

  it("cada llamada deja su entrada, con la acción y el status", async () => {
    const propia = await credencial("lisboa", [...PERMISOS_POR_AGENTE.lisboa])
    const c = await contacto()
    await otorgarConsentimiento({ contacto_id: c.id, canal: "email", fuente: "admin" })
    const t = await tarea(c.id)
    await enviar("/api/agentes/v1/borradores", propia.token, bloque(t))

    const bloqueo = await esperarBitacora(propia.id, "lisboa.bloque")
    expect(bloqueo).toBeTruthy()
    expect(bloqueo?.status_http).toBe(201)
    expect(bloqueo?.resultado).toBe("ok")
  })
})
