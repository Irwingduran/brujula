import type { PresenciaEje, PresenciaTono } from "@/lib/presencia/veredicto"

/**
 * Los 22 criterios que se marcan a mano en brujula-expo/visita.html, con el
 * texto que imprime la tarjeta por cada opción. Copia fiel de `ITEMS` de esa
 * herramienta: el CSV guarda sólo `{ itemId: índiceDeOpción }`, y con esta
 * tabla se reconstruyen las líneas y su tono sin depender del texto exportado.
 * Si cambia visita.html, cambia esto.
 */
export type VisitaEje = "enc" | "web" | "red" | "msg" | "coh"

export interface VisitaItem {
  id: string
  eje: VisitaEje
  /** Una entrada por opción: [texto de la tarjeta, tono]. Tono "" = neutro (no cuenta). */
  opciones: [string, PresenciaTono | ""][]
}

export const VISITA_ITEMS: VisitaItem[] = [
  { id: "g_nombre", eje: "enc", opciones: [
    ["Buscando tu nombre en Google no apareces en la primera página.", "bad"],
    ["Buscando tu nombre en Google apareces en la primera página.", "good"],
  ] },
  { id: "g_vende", eje: "enc", opciones: [
    ["Quien busca lo que vendes sin saber tu nombre, no te encuentra.", "bad"],
    ["Apareces cuando alguien busca lo que vendes, sin conocerte.", "good"],
  ] },
  { id: "m_ficha", eje: "enc", opciones: [
    ["No tienes ficha en Google Maps: no existes para quien busca cerca.", "bad"],
    ["Tu ficha de Google Maps está incompleta (horario, fotos, teléfono o categoría).", "mid"],
    ["Tu ficha de Google Maps está completa.", "good"],
  ] },
  { id: "m_resenas", eje: "enc", opciones: [
    ["No tienes reseñas: un desconocido no tiene razón para confiar.", "bad"],
    ["Tienes pocas reseñas; todavía no pesan frente a un competidor.", "mid"],
    ["Tienes 10 o más reseñas.", "good"],
  ] },
  { id: "m_recientes", eje: "enc", opciones: [
    ["Tus reseñas están viejas o sin responder.", "bad"],
    ["Reseñas recientes y respondidas.", "good"],
  ] },
  { id: "m_rating", eje: "enc", opciones: [
    ["", ""],
    ["Tu calificación en Google es menor a 4.0 y eso lo ve todo el que te busca.", "bad"],
  ] },

  { id: "w_tiene", eje: "web", opciones: [
    ["No tienes sitio web; todo depende de redes o de que te conozcan.", "bad"],
    ["Tienes sitio web.", "good"],
  ] },
  { id: "w_movil", eje: "web", opciones: [
    ["Tu sitio se ve mal en celular o marca 'no seguro'.", "bad"],
    ["Tu sitio carga bien en celular.", "good"],
  ] },
  { id: "w_claro", eje: "web", opciones: [
    ["Entrando a tu sitio no queda claro qué vendes ni a quién.", "bad"],
    ["Tu sitio deja claro qué vendes.", "good"],
  ] },
  { id: "w_contacto", eje: "web", opciones: [
    ["Quien llega a tu sitio no tiene cómo contactarte en un clic.", "bad"],
    ["Tu sitio tiene contacto inmediato.", "good"],
  ] },
  { id: "w_vigente", eje: "web", opciones: [
    ["Tu sitio tiene información caducada.", "bad"],
    ["Tu sitio está al día.", "good"],
  ] },
  { id: "w_compra", eje: "web", opciones: [
    ["Toda venta pasa por una persona; nada se cotiza solo.", "mid"],
    ["Se puede cotizar o comprar en línea.", "good"],
  ] },
  { id: "w_mide", eje: "web", opciones: [
    ["Tu sitio no mide nada: no sabes quién entra, de dónde viene ni qué hace.", "bad"],
    ["Tu sitio mide visitas.", "good"],
    ["", ""],
  ] },

  { id: "r_tiene", eje: "red", opciones: [
    ["No tienes redes activas.", "bad"],
    ["Tienes redes.", "good"],
  ] },
  { id: "r_reciente", eje: "red", opciones: [
    ["Tu última publicación tiene más de 30 días: para un desconocido pareces cerrado.", "bad"],
    ["Publicaste en los últimos 30 días.", "good"],
  ] },
  { id: "r_bio", eje: "red", opciones: [
    ["Tu bio no dice qué vendes ni cómo contactarte.", "bad"],
    ["Tu bio dice qué vendes y cómo contactar.", "good"],
  ] },
  { id: "r_contenido", eje: "red", opciones: [
    ["Tu contenido no muestra producto, precio ni proceso.", "mid"],
    ["Tu contenido muestra lo que vendes.", "good"],
  ] },
  { id: "a_anuncios", eje: "red", opciones: [
    ["", ""],
    ["Estás pagando anuncios.", "mid"],
    ["", ""],
  ] },

  { id: "wa_business", eje: "msg", opciones: [
    ["Tu WhatsApp es personal: sin horario, sin catálogo, sin bienvenida; el cliente escribe a ciegas.", "mid"],
    ["Tienes WhatsApp Business con perfil básico.", "good"],
    ["Tu WhatsApp Business tiene catálogo o mensaje de bienvenida.", "good"],
    ["", ""],
  ] },

  { id: "c_datos", eje: "coh", opciones: [
    ["Tus datos no coinciden entre Google, sitio y redes; alguien va a llamar a un número equivocado.", "bad"],
    ["Tus datos son consistentes en todos lados.", "good"],
    ["", ""],
  ] },
  { id: "c_stand", eje: "coh", opciones: [
    ["El QR o la dirección que promocionas en el stand no funciona.", "bad"],
    ["Lo que promocionas en el stand sí funciona.", "good"],
    ["", ""],
  ] },
]

/** Opciones de la prueba del mensaje (MSG_OPTS en visita.html), en el mismo orden. */
export const VISITA_MENSAJE = [
  { label: "Sin respuesta", texto: "Te escribimos y no hubo respuesta.", tono: "bad" },
  { label: "> 24 h", texto: "Te escribimos y la respuesta tardó más de un día.", tono: "bad" },
  { label: "1–24 h", texto: "Te escribimos y respondiste el mismo día.", tono: "mid" },
  { label: "< 1 h", texto: "Te escribimos y respondiste en menos de una hora.", tono: "good" },
  { label: "No probado", texto: "", tono: "" },
] as const satisfies readonly { label: string; texto: string; tono: PresenciaTono | "" }[]

/** Redes, mensaje y anuncios caen en "¿Estás vivo?" del resultado público. */
export const VISITA_EJE_A_PRESENCIA: Record<VisitaEje, PresenciaEje | "coh"> = {
  enc: "enc",
  web: "web",
  red: "vivo",
  msg: "vivo",
  coh: "coh",
}
