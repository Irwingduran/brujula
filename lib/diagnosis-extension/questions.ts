import { z } from "zod"

export type ExtensionQuestion = {
  id: string
  label: string
  help?: string
  type: "single" | "multiple" | "text"
  options?: { value: string; label: string }[]
  required: boolean
}

// Fase 2A: siete preguntas incrementales. Sin Google Business, indicadores
// ni fuentes externas: esas integraciones quedan deliberadamente para 2B/2C.
export const EXTENSION_QUESTION_PLAN: ExtensionQuestion[] = [
  { id: "codigo_postal", label: "¿Cuál es el código postal principal de tu negocio?", help: "Lo usamos sólo para contextualizar tu zona de operación.", type: "text", required: true },
  { id: "alcance", label: "¿Cuál es tu alcance comercial actual?", type: "single", required: true, options: [{ value: "local", label: "Local" }, { value: "regional", label: "Regional" }, { value: "nacional", label: "Nacional" }, { value: "internacional", label: "Internacional" }] },
  { id: "modelo_operativo", label: "¿Cómo opera principalmente tu negocio?", type: "single", required: true, options: [{ value: "presencial", label: "Principalmente presencial" }, { value: "digital", label: "Principalmente digital" }, { value: "hibrido", label: "Presencial y digital" }] },
  { id: "tipo_cliente", label: "¿A quién le vendes?", type: "multiple", required: true, options: [{ value: "b2c", label: "Personas consumidoras (B2C)" }, { value: "b2b", label: "Otras empresas (B2B)" }, { value: "gobierno", label: "Gobierno o instituciones" }] },
  { id: "volumen", label: "¿Qué volumen aproximado atiendes al mes?", type: "single", required: true, options: [{ value: "1_10", label: "1 a 10 clientes o pedidos" }, { value: "11_50", label: "11 a 50" }, { value: "51_200", label: "51 a 200" }, { value: "201_plus", label: "Más de 200" }, { value: "no_se", label: "No lo medimos todavía" }] },
  { id: "canales", label: "¿Por qué canales llegan hoy tus clientes?", type: "multiple", required: true, options: [{ value: "referidos", label: "Referidos" }, { value: "redes", label: "Redes sociales" }, { value: "web", label: "Sitio web o buscadores" }, { value: "whatsapp", label: "WhatsApp" }, { value: "marketplace", label: "Marketplace" }, { value: "punto_venta", label: "Punto de venta" }] },
  { id: "linea_base", label: "¿Qué dato usas para saber si estás mejorando?", type: "single", required: true, options: [{ value: "ventas", label: "Ventas o ingresos" }, { value: "clientes", label: "Clientes o pedidos" }, { value: "tiempo", label: "Tiempo de respuesta u operación" }, { value: "ninguno", label: "Aún no medimos una línea base" }] },
]

const answerValue = z.union([z.string().trim().min(1).max(120), z.array(z.string().trim().min(1).max(80)).min(1).max(8)])
export const ExtensionAnswerSchema = z.object({
  questionId: z.string().min(1),
  value: answerValue,
})

export function validateExtensionAnswer(question: ExtensionQuestion, value: z.infer<typeof ExtensionAnswerSchema>["value"]) {
  if (question.type === "text") {
    if (typeof value !== "string") return false
    return question.id !== "codigo_postal" || /^\d{5}$/.test(value)
  }
  if (question.type === "single") {
    return typeof value === "string" && question.options?.some((option) => option.value === value)
  }
  return Array.isArray(value) && value.every((item) => question.options?.some((option) => option.value === item))
}
