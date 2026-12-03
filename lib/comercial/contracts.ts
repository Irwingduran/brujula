import { z } from "zod"
import { ORIGENES_TIPO, TRATOS } from "@/lib/agentes/estados"

export const ETAPAS = {
  contacto_inicial: "Contacto inicial",
  diagnostico_pendiente: "Diagnóstico pendiente / incompleto",
  diagnostico_completo: "Diagnóstico completo",
  seguimiento: "Conversación de seguimiento",
  videollamada_confirmada: "Videollamada confirmada",
  propuesta: "Propuesta",
  contrato: "Contrato en revisión",
  cerrado: "Cerrado ganado",
  declinado: "Declinó / cerrado perdido",
  pausado: "En pausa",
  intervencion_humana: "Requiere intervención humana",
} as const

export const ACCIONES = {
  interna: "Revisión interna",
  email: "Contactar por correo",
  whatsapp: "Contactar por WhatsApp",
  llamada: "Llamar por teléfono",
  invitar: "Invitar a videollamada",
  preparar: "Preparar videollamada",
  propuesta: "Preparar / revisar propuesta",
  contrato: "Preparar / revisar contrato",
} as const

const texto = z.string().trim().min(1).max(200)
const opcional = z.string().trim().max(200).nullable()
export const ContactoSchema = z.object({
  nombre: texto,
  negocio: texto,
  origen: texto,
  email: z.union([z.string().trim().email().max(254), z.literal(""), z.null()]).transform(v => v ? v.toLowerCase() : null),
  telefono: z.union([z.string().trim().regex(/^\+?[\d ()-]{10,25}$/).refine(v => /^\d{10,15}$/.test(v.replace(/\D/g, "")), "El teléfono debe tener de 10 a 15 dígitos"), z.literal(""), z.null()]).transform(v => v ? v.replace(/\D/g, "") : null),
  canal: z.enum(["sin_canal", "email", "whatsapp", "telefono", "presencial"]),
  etapa: z.enum(Object.keys(ETAPAS) as [keyof typeof ETAPAS, ...Array<keyof typeof ETAPAS>]),
  siguiente_accion: opcional,
  siguiente_tipo: z.enum(Object.keys(ACCIONES) as [keyof typeof ACCIONES, ...Array<keyof typeof ACCIONES>]).nullable(),
  siguiente_fecha: z.string().datetime({ offset: true }).nullable(),
  llamada_confirmada_at: z.string().datetime({ offset: true }).nullable(),
  lead_id: opcional,
  wizard_session_id: opcional,
  // PR3 — lo que Lisboa necesita para redactar. Opcionales y nullish: el panel
  // manda de vuelta lo que cargó, incluido null, y eso tiene que pasar.
  nombre_contacto: opcional.optional(),
  trato: z.enum(TRATOS).nullish(),
  origen_tipo: z.enum(ORIGENES_TIPO).nullish(),
  evento_nombre: opcional.optional(),
  zona_horaria: opcional.optional(),
  horario_preferido: opcional.optional(),
  nota: z.string().trim().min(1, "Escribe una nota para el historial").max(4000),
  tipo: z.enum(["registro", "nota", "respuesta", "accion_completada", "cambio"]),
  request_id: z.string().uuid(),
  version: z.number().int().nonnegative(),
  // El admin ya revisó el aviso de posible duplicado y confirma que es otra persona.
  confirmar_duplicado: z.boolean().optional(),
}).strict().superRefine((v, ctx) => {
  const error = (message: string) => ctx.addIssue({ code: "custom", message })
  const terminal = ["cerrado", "declinado"].includes(v.etapa)
  if (!terminal && (!v.siguiente_accion || !v.siguiente_tipo || !v.siguiente_fecha)) error("Asigna una siguiente acción con fecha")
  if (terminal && (v.siguiente_accion || v.siguiente_tipo || v.siguiente_fecha)) error("Un cierre debe cancelar la siguiente acción")
  if (v.canal === "email" && !v.email) error("Falta el correo del canal disponible")
  if (["whatsapp", "telefono"].includes(v.canal) && !v.telefono) error("Falta el teléfono del canal disponible")
  if (v.siguiente_tipo === "email" && !v.email) error("No hay correo para esta acción")
  if (["whatsapp", "llamada"].includes(v.siguiente_tipo ?? "") && !v.telefono) error("No hay teléfono para esta acción")
  if (v.llamada_confirmada_at && ["contacto_inicial", "diagnostico_pendiente", "diagnostico_completo", "seguimiento"].includes(v.etapa)) error("Una reserva verificada debe pasar a videollamada confirmada o una etapa posterior")
  if (v.siguiente_tipo === "invitar" && !v.email && !v.telefono && v.canal !== "presencial") error("No hay canal para invitar a la videollamada")
  if (["pausado", "intervencion_humana"].includes(v.etapa) && v.siguiente_tipo !== "interna") error("La pausa o intervención requiere una revisión interna")
  if (v.etapa === "videollamada_confirmada" && !v.llamada_confirmada_at) error("Registra la fecha y hora confirmadas de la videollamada")
  if (v.siguiente_tipo === "invitar" && (v.llamada_confirmada_at || ["propuesta", "contrato"].includes(v.etapa))) error("Ya no corresponde invitar a una videollamada; asigna el siguiente paso")
  if (v.etapa === "videollamada_confirmada" && !["preparar", "interna"].includes(v.siguiente_tipo ?? "")) error("Una llamada confirmada requiere preparación o revisión interna")
  if (v.tipo === "respuesta" && !["seguimiento", "videollamada_confirmada", "propuesta", "contrato", "cerrado", "declinado", "pausado", "intervencion_humana"].includes(v.etapa)) error("La respuesta debe cambiar el seguimiento o cerrar el contacto")
})

export type ContactoInput = z.infer<typeof ContactoSchema>
