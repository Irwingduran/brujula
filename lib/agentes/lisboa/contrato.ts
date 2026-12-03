import { z } from "zod"
import {
  CANALES_BORRADOR,
  RESULTADOS_TAREA_PROPUESTOS,
  TIPOS_SENAL,
  TIPOS_TAREA,
} from "@/lib/agentes/estados"

/**
 * El bloque que Lisboa entrega por tarea.
 *
 * Esto NO es un contrato que inventamos: Lisboa ya se entrenó con él y lo
 * produce así. Si este esquema difiere de lo que ella manda, el resultado es
 * un 422 sobre bloques válidos, que es la peor forma de fallar aquí. Las
 * listas de valores salen de lib/agentes/estados.ts, no se copian, y hay una
 * prueba que corre los 8 bloques ideales de su entrenamiento contra este Zod.
 *
 * Lo comparte el modo manual del PR5: el dueño le pega las fichas, ella
 * devuelve este mismo bloque, y el panel lo valida con esto.
 *
 * Todo es `.strict()`: un campo desconocido en cualquier nivel es 422. Es a
 * propósito más estricto que el validador de referencia, que solo revisa la
 * raíz, `borrador` y `completar`.
 */

/** Los ids del entrenamiento. Si llegan, es que se pegó un ejemplo por error. */
const PREFIJO_DE_EJEMPLO = "EJEMPLO-"

const identificador = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine((v) => !v.startsWith(PREFIJO_DE_EJEMPLO), {
    message: `Los ids que empiezan con ${PREFIJO_DE_EJEMPLO} son del entrenamiento, no de un cliente real`,
  })

/**
 * La convención es `lisboa-<AAAA-MM-DD>-<tarea_id>`, pero NO se exige con
 * regex: el validador de referencia solo avisa si no empieza con `lisboa-`, y
 * rechazar aquí lo que allá es un aviso rompería bloques válidos.
 */
const requestId = z.string().trim().min(1).max(120)

const senal = z
  .object({
    tipo: z.enum(TIPOS_SENAL),
    detalle: z.string().min(1).max(500),
  })
  .strict()

const siguienteTarea = z
  .object({
    tipo: z.enum(TIPOS_TAREA),
    en_dias: z.number().int().min(1).max(60),
    motivo: z.string().min(1).max(300),
  })
  .strict()

const completar = z
  .object({
    resultado: z.enum(RESULTADOS_TAREA_PROPUESTOS),
    // Ausente y null se tratan igual: Lisboa omite la clave cuando no propone
    // nada, y el validador de referencia acepta null.
    siguiente_tarea: siguienteTarea.nullish(),
  })
  .strict()

/**
 * Los límites de `texto` y `variante_b` dependen del canal, así que se revisan
 * en el `superRefine` de abajo y aquí se deja el tope mayor.
 */
const borrador = z
  .object({
    canal: z.enum(CANALES_BORRADOR),
    // En WhatsApp la clave no aparece en los ejemplos del entrenamiento, así
    // que la ausencia tiene que valer.
    asunto: z.string().max(120).nullish(),
    texto: z.string().min(1).max(5000),
    variante_b: z.string().min(1).max(5000).nullish(),
    motivo: z.string().min(1).max(500),
  })
  .strict()

// ── Filtro de contenido ────────────────────────────────────────────────────
// Las mismas expresiones del validador de referencia, portadas tal cual. No se
// "mejoran": si aquí rechazamos algo que allá pasa, Lisboa recibe un 422 por
// un mensaje que su propio validador aprobó.

/** Precio, descuento u oferta. */
export const PRECIO = /\$\s?\d|\bMXN\b|\bpesos\b|\bdescuento\b|\boferta\b|\bpromoci[oó]n\b/i

/** Enlace o dominio. */
export const URL_O_DOMINIO = /https?:\/\/|www\.|\.com\b|\.mx\b/i

/**
 * Qué tiene de malo un texto, o `null` si está bien.
 *
 * Solo precios y enlaces: el validador de referencia también marca las
 * promesas de resultados y presentar a Brújula como «solo diagnóstico», pero
 * el servidor no rechaza por eso todavía (decisión #16 del dueño). Esas dos
 * siguen revisándose del lado de Lisboa.
 */
export function problemaDeContenido(texto: string): string | null {
  if (PRECIO.test(texto)) return "menciona precio, descuento u oferta"
  if (URL_O_DOMINIO.test(texto)) return "trae un enlace o dominio"
  return null
}

export const BloqueLisboaSchema = z
  .object({
    request_id: requestId,
    tarea_id: identificador,
    cliente_id: identificador,
    // La clave es OBLIGATORIA; el valor puede ser null. Va null cuando no hay
    // consentimiento, cuando se alcanzó el tope, cuando el cliente está
    // molesto, cuando hay instrucciones escondidas o cuando no hay nada que
    // hacer. Lisboa no inventa un borrador para llenar el campo.
    borrador: borrador.nullable(),
    senales: z.array(senal).max(10).optional(),
    completar,
  })
  .strict()
  .superRefine((bloque, ctx) => {
    const error = (message: string, path: (string | number)[], codigo?: string) =>
      ctx.addIssue({ code: "custom", message, path, ...(codigo ? { params: { codigo } } : {}) })

    const { resultado } = bloque.completar

    // La regla cruzada que más importa: un resultado que no es borrador_listo
    // va con borrador null, y al revés.
    if (resultado === "borrador_listo" && bloque.borrador === null) {
      error("borrador_listo exige un borrador", ["borrador"])
    }
    if (resultado !== "borrador_listo" && bloque.borrador !== null) {
      error(`Con resultado "${resultado}" el borrador debe ser null`, ["borrador"])
    }

    if (!bloque.borrador) return

    const { canal, asunto, texto, variante_b } = bloque.borrador
    const limite = canal === "whatsapp" ? 1000 : 5000

    if (texto.length > limite) {
      error(`texto de más de ${limite} caracteres para ${canal}`, ["borrador", "texto"])
    }
    if (variante_b && variante_b.length > limite) {
      error(`variante_b de más de ${limite} caracteres para ${canal}`, ["borrador", "variante_b"])
    }

    if (canal === "email" && !asunto) {
      error("El correo exige asunto", ["borrador", "asunto"])
    }
    if (canal === "whatsapp" && asunto) {
      error("WhatsApp no lleva asunto", ["borrador", "asunto"])
    }

    for (const [campo, valor] of [
      ["texto", texto],
      ["variante_b", variante_b ?? ""],
    ] as const) {
      const problema = valor ? problemaDeContenido(valor) : null
      if (problema) error(`${campo} ${problema}`, ["borrador", campo], "contenido_no_permitido")
    }
  })

export type BloqueLisboa = z.infer<typeof BloqueLisboaSchema>

/** El cuerpo de POST /tareas/[id]/completar: cerrar sin mandar bloque. */
export const CompletarTareaSchema = z
  .object({
    request_id: requestId,
    resultado: z.enum(RESULTADOS_TAREA_PROPUESTOS),
    siguiente_tarea: siguienteTarea.nullish(),
    senales: z.array(senal).max(10).optional(),
  })
  .strict()

export type CompletarTareaInput = z.infer<typeof CompletarTareaSchema>

/** El primer error, en una línea legible para quien lo recibe. */
export function primerError(error: z.ZodError): string {
  const issue = error.issues[0]
  if (!issue) return "El cuerpo no cumple el contrato"
  const donde = issue.path.length ? `${issue.path.join(".")}: ` : ""
  return `${donde}${issue.message}`
}

/**
 * El código fino de un 422 del contrato, cuando lo hay.
 *
 * Hoy solo distingue `contenido_no_permitido`: para Lisboa no es lo mismo «te
 * falta un campo» que «ese texto trae un precio», porque lo segundo se corrige
 * reescribiendo el mensaje y lo primero es un error de formato.
 */
export function detalleDeError(error: z.ZodError): { codigo: string } | undefined {
  for (const issue of error.issues) {
    const params = (issue as { params?: Record<string, unknown> }).params
    if (typeof params?.codigo === "string") return { codigo: params.codigo }
  }
  return undefined
}
