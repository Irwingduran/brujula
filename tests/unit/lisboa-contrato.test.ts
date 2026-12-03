// El contrato de Lisboa. Esta prueba es el candado contra la deriva: Lisboa ya
// se entrenó con este formato, así que si el Zod y su entrenamiento se separan,
// el resultado es un 422 sobre bloques válidos.
//
// El fixture son los 8 bloques de salida ideal de su entrenamiento, copiados
// tal cual, con UN solo cambio: el prefijo EJEMPLO- de los tres ids pasa a
// prueba-, porque el Zod rechaza a propósito los ids del entrenamiento. Ni el
// texto ni los motivos se tocaron.
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import {
  BloqueLisboaSchema,
  CompletarTareaSchema,
  PRECIO,
  URL_O_DOMINIO,
  primerError,
  problemaDeContenido,
} from "@/lib/agentes/lisboa/contrato"

const EJEMPLOS = JSON.parse(
  readFileSync("tests/unit/fixtures/lisboa-ejemplos.json", "utf8"),
) as Record<string, unknown>[]

/** Un bloque mínimo y válido, para alterar un campo a la vez. */
const bloque = (cambios: Record<string, unknown> = {}) => ({
  request_id: "lisboa-2026-12-01-prueba-T100",
  tarea_id: "prueba-T100",
  cliente_id: "prueba-C100",
  borrador: {
    canal: "whatsapp",
    texto: "Hola, soy FIRMANTE de Brújula. ¿Pudiste ver tu resultado?",
    motivo: "Día 1 de la secuencia.",
  },
  senales: [{ tipo: "dato_faltante", detalle: "Falta el firmante." }],
  completar: { resultado: "borrador_listo" },
  ...cambios,
})

describe("los 8 bloques del entrenamiento pasan", () => {
  it("el fixture trae los 8", () => {
    expect(EJEMPLOS).toHaveLength(8)
  })

  for (const [i, ejemplo] of EJEMPLOS.entries()) {
    it(`ejemplo ${i + 1} (${ejemplo.tarea_id})`, () => {
      const r = BloqueLisboaSchema.safeParse(ejemplo)
      expect(r.success, r.success ? "" : primerError(r.error)).toBe(true)
    })
  }

  it("cubren los dos casos que más se rompen: borrador null y sin siguiente_tarea", () => {
    const conNull = EJEMPLOS.filter((e) => e.borrador === null)
    expect(conNull.length).toBeGreaterThanOrEqual(3)
    const sinSiguiente = EJEMPLOS.filter(
      (e) => !(e.completar as Record<string, unknown>).siguiente_tarea,
    )
    expect(sinSiguiente.length).toBeGreaterThanOrEqual(1)
  })

  it("con los ids originales EJEMPLO-, el Zod los rechaza", () => {
    // Si alguien pega un ejemplo del entrenamiento en producción, no pasa.
    for (const ejemplo of EJEMPLOS) {
      const original = {
        ...ejemplo,
        tarea_id: String(ejemplo.tarea_id).replace("prueba-", "EJEMPLO-"),
        cliente_id: String(ejemplo.cliente_id).replace("prueba-", "EJEMPLO-"),
      }
      expect(BloqueLisboaSchema.safeParse(original).success).toBe(false)
    }
  })
})

describe("los valores viejos se rechazan, y se dice cuál es el nuevo", () => {
  it("la señal «riesgo» ya es «en_riesgo»", () => {
    const r = BloqueLisboaSchema.safeParse(
      bloque({ senales: [{ tipo: "riesgo", detalle: "Tres sin respuesta." }] }),
    )
    expect(r.success).toBe(false)
  })

  it("el resultado «escalar_al_dueno» ya es «requiere_humano»", () => {
    const r = BloqueLisboaSchema.safeParse(
      bloque({ borrador: null, completar: { resultado: "escalar_al_dueno" } }),
    )
    expect(r.success).toBe(false)
  })
})

describe("la regla cruzada de borrador y resultado", () => {
  it("borrador_listo exige borrador", () => {
    const r = BloqueLisboaSchema.safeParse(bloque({ borrador: null }))
    expect(r.success).toBe(false)
    expect(primerError((r as { error: never }).error)).toContain("borrador")
  })

  it("cualquier otro resultado exige borrador null", () => {
    for (const resultado of ["sin_accion", "requiere_humano", "cliente_respondio", "descartar"]) {
      const r = BloqueLisboaSchema.safeParse(bloque({ completar: { resultado } }))
      expect(r.success, resultado).toBe(false)
    }
  })

  it("y con borrador null, esos resultados pasan", () => {
    for (const resultado of ["sin_accion", "requiere_humano", "cliente_respondio", "descartar"]) {
      const r = BloqueLisboaSchema.safeParse(
        bloque({ borrador: null, senales: [], completar: { resultado } }),
      )
      expect(r.success, resultado).toBe(true)
    }
  })
})

describe("campos desconocidos: 422 en cualquier nivel", () => {
  it("en la raíz", () => {
    expect(BloqueLisboaSchema.safeParse(bloque({ resumen: "una línea" })).success).toBe(false)
  })

  it("en borrador", () => {
    const r = BloqueLisboaSchema.safeParse(
      bloque({ borrador: { ...bloque().borrador, prioridad: "alta" } }),
    )
    expect(r.success).toBe(false)
  })

  it("en completar", () => {
    const r = BloqueLisboaSchema.safeParse(
      bloque({ completar: { resultado: "borrador_listo", notas: "x" } }),
    )
    expect(r.success).toBe(false)
  })

  it("en siguiente_tarea y en una señal (más estricto que el validador)", () => {
    const conTarea = BloqueLisboaSchema.safeParse(
      bloque({
        completar: {
          resultado: "borrador_listo",
          siguiente_tarea: { tipo: "sin_respuesta", en_dias: 3, motivo: "x", urgente: true },
        },
      }),
    )
    expect(conTarea.success).toBe(false)
    const conSenal = BloqueLisboaSchema.safeParse(
      bloque({ senales: [{ tipo: "otro", detalle: "x", prioridad: 1 }] }),
    )
    expect(conSenal.success).toBe(false)
  })
})

describe("el borrador", () => {
  it("un canal inventado no pasa", () => {
    const r = BloqueLisboaSchema.safeParse(
      bloque({ borrador: { ...bloque().borrador, canal: "sms" } }),
    )
    expect(r.success).toBe(false)
  })

  it("el correo exige asunto; WhatsApp no lo lleva", () => {
    const emailSinAsunto = BloqueLisboaSchema.safeParse(
      bloque({ borrador: { ...bloque().borrador, canal: "email" } }),
    )
    expect(emailSinAsunto.success).toBe(false)

    const whatsappConAsunto = BloqueLisboaSchema.safeParse(
      bloque({ borrador: { ...bloque().borrador, asunto: "Tu plan" } }),
    )
    expect(whatsappConAsunto.success).toBe(false)
  })

  it("en WhatsApp la clave asunto puede faltar o ir en null", () => {
    expect(BloqueLisboaSchema.safeParse(bloque()).success).toBe(true)
    const conNull = BloqueLisboaSchema.safeParse(
      bloque({ borrador: { ...bloque().borrador, asunto: null } }),
    )
    expect(conNull.success).toBe(true)
  })

  it("texto vacío no pasa, y el límite depende del canal", () => {
    expect(
      BloqueLisboaSchema.safeParse(bloque({ borrador: { ...bloque().borrador, texto: "" } })).success,
    ).toBe(false)

    const largo = "a".repeat(1001)
    expect(
      BloqueLisboaSchema.safeParse(bloque({ borrador: { ...bloque().borrador, texto: largo } }))
        .success,
      "1001 en WhatsApp",
    ).toBe(false)
    expect(
      BloqueLisboaSchema.safeParse(
        bloque({
          borrador: { ...bloque().borrador, canal: "email", asunto: "Tu plan", texto: largo },
        }),
      ).success,
      "1001 en correo",
    ).toBe(true)
  })
})

describe("siguiente_tarea", () => {
  it("la clave puede faltar, o ir en null (igual que ausente)", () => {
    expect(BloqueLisboaSchema.safeParse(bloque()).success).toBe(true)
    const conNull = BloqueLisboaSchema.safeParse(
      bloque({ completar: { resultado: "borrador_listo", siguiente_tarea: null } }),
    )
    expect(conNull.success).toBe(true)
  })

  it("en_dias va de 1 a 60 y debe ser entero", () => {
    for (const en_dias of [0, 61, 2.5, -1]) {
      const r = BloqueLisboaSchema.safeParse(
        bloque({
          completar: {
            resultado: "borrador_listo",
            siguiente_tarea: { tipo: "sin_respuesta", en_dias, motivo: "x" },
          },
        }),
      )
      expect(r.success, String(en_dias)).toBe(false)
    }
  })
})

describe("filtro de contenido (las expresiones del validador de referencia)", () => {
  it("precio, descuento, oferta y promoción, con y sin mayúsculas", () => {
    for (const texto of [
      "Te sale en $500",
      "Te sale en $ 500",
      "Cuesta 9000 MXN",
      "Son mil pesos",
      "Tengo un descuento",
      "Es una OFERTA",
      "Hay una Promoción",
      "Hay una promocion",
    ]) {
      expect(PRECIO.test(texto), texto).toBe(true)
    }
    expect(PRECIO.test("Hola, ¿cómo vas?")).toBe(false)
  })

  it("enlaces y dominios", () => {
    for (const texto of [
      "Mira https://brujula.mx",
      "Mira HTTP://algo",
      "Entra a www.algo",
      "Es ejemplo.com",
      "Es ejemplo.mx",
    ]) {
      expect(URL_O_DOMINIO.test(texto), texto).toBe(true)
    }
    expect(URL_O_DOMINIO.test("Te escribo por tu diagnóstico")).toBe(false)
  })

  it("problemaDeContenido dice qué pasó, y null cuando está bien", () => {
    expect(problemaDeContenido("Son $500")).toContain("precio")
    expect(problemaDeContenido("Entra a www.algo")).toContain("enlace")
    expect(problemaDeContenido("Hola, soy FIRMANTE de Brújula.")).toBeNull()
  })

  it("un precio o un enlace en el texto, o en la variante B, rechaza el bloque", () => {
    const conPrecio = BloqueLisboaSchema.safeParse(
      bloque({ borrador: { ...bloque().borrador, texto: "Te sale en $500" } }),
    )
    expect(conPrecio.success).toBe(false)

    const conUrlEnVariante = BloqueLisboaSchema.safeParse(
      bloque({ borrador: { ...bloque().borrador, variante_b: "Mira https://ejemplo.test" } }),
    )
    expect(conUrlEnVariante.success).toBe(false)
  })

  it("las promesas de resultados NO se rechazan en el servidor (decisión #16)", () => {
    // El validador de referencia las marca; aquí solo se filtran precios y
    // enlaces. Queda escrito para que el día que se decida, se vea dónde va.
    const r = BloqueLisboaSchema.safeParse(
      bloque({ borrador: { ...bloque().borrador, texto: "Te garantizo el resultado" } }),
    )
    expect(r.success).toBe(true)
  })
})

describe("los ids y el request_id", () => {
  it("el request_id no se exige con regex: el validador solo avisa", () => {
    const r = BloqueLisboaSchema.safeParse(bloque({ request_id: "cualquier-cosa" }))
    expect(r.success).toBe(true)
  })

  it("pero vacío o larguísimo no pasa", () => {
    expect(BloqueLisboaSchema.safeParse(bloque({ request_id: "" })).success).toBe(false)
    expect(BloqueLisboaSchema.safeParse(bloque({ request_id: "a".repeat(121) })).success).toBe(false)
  })

  it("tarea_id y cliente_id: de 1 a 64", () => {
    expect(BloqueLisboaSchema.safeParse(bloque({ tarea_id: "" })).success).toBe(false)
    expect(BloqueLisboaSchema.safeParse(bloque({ cliente_id: "a".repeat(65) })).success).toBe(false)
  })
})

describe("senales", () => {
  it("si falta la clave, pasa (cuenta como ninguna)", () => {
    const sinSenales = { ...bloque() }
    delete (sinSenales as Record<string, unknown>).senales
    expect(BloqueLisboaSchema.safeParse(sinSenales).success).toBe(true)
  })

  it("máximo 10, y el detalle de 1 a 500", () => {
    const once = Array.from({ length: 11 }, () => ({ tipo: "otro", detalle: "x" }))
    expect(BloqueLisboaSchema.safeParse(bloque({ senales: once })).success).toBe(false)
    expect(
      BloqueLisboaSchema.safeParse(bloque({ senales: [{ tipo: "otro", detalle: "" }] })).success,
    ).toBe(false)
  })
})

describe("el cuerpo de completar una tarea", () => {
  it("acepta lo mínimo y rechaza lo desconocido", () => {
    expect(
      CompletarTareaSchema.safeParse({
        request_id: "lisboa-2026-12-01-prueba-T100-completar",
        resultado: "sin_accion",
      }).success,
    ).toBe(true)
    expect(
      CompletarTareaSchema.safeParse({
        request_id: "x",
        resultado: "sin_accion",
        borrador: null,
      }).success,
    ).toBe(false)
  })
})
