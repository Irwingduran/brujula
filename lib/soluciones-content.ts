/**
 * Copy de /soluciones.
 *
 * Reglas de este archivo (ver design-system/brujula/pages/soluciones.md):
 * - Sólo datos serializables: sin JSX, sin componentes y sin iconos.
 * - Cada pieza dice qué hace, no qué cuesta. Sin precios mientras la landing
 *   prometa "pagas por ese trabajo, no una iguala mensual" (BUG-024), y sin
 *   promesas de resultado mientras DEC-027 no se resuelva: el catálogo trae
 *   un `roi_estimate` escrito a mano en los 29 servicios y aquí no se publica.
 * - Nombre, tiempo y entregables salen del catálogo real (lib/servicios).
 *   El "hoy", el "con esto" y el caso se escriben a mano, en la voz de
 *   Brújula (lib/ai/tono.ts): de tú, frases cortas, sin palabras de consultor.
 * - Ninguna pieza se publica sin caso concreto: es la parte que convence.
 */

export const SOLUCIONES_PATH = "/soluciones"

// ── ENTRADA ──

export const ENTRADA = {
  badge: "Lo que podemos construir",
  headline: {
    prefix: "Esto es lo que",
    highlight: "existe",
    suffix: "cuando tu plan lo pide.",
  },
  subtitle:
    "Cada una resuelve un problema concreto. Qué de esto te toca no lo decide esta página: lo dice tu diagnóstico.",
  ctaPrimario: "Ver qué me toca a mí",
  ctaSecundario: "Bajar a las soluciones",
} as const

/** Pie de todas las piezas. Es la regla de la página, no un adorno. */
export const NOTA_PLAN = "Aparece en tu plan sólo si tu diagnóstico lo pide."

// ── DOLORES ──
// Los mismos seis del wizard (lib/constants.ts), en el mismo orden. Agrupar
// por dolor y no por industria es lo que hace el resto del sitio.

export const DOLORES = [
  {
    id: "procesos_manuales",
    /** Para las fichas del celular, donde no cabe el título. */
    corto: "A mano",
    titulo: "Haces a mano lo que podría hacerse solo",
    resumen: "Lo repetitivo se te come el día y no deja rastro.",
  },
  {
    id: "falta_visibilidad",
    /** Para las fichas del celular, donde no cabe el título. */
    corto: "Sin números",
    titulo: "No sabes con qué números decides",
    resumen: "Tienes datos en cuatro lados y ninguna foto completa.",
  },
  {
    id: "ventas_estancadas",
    /** Para las fichas del celular, donde no cabe el título. */
    corto: "Ventas",
    titulo: "Llegan clientes, pero las ventas no se mueven",
    resumen: "Se te caen en el camino y no sabes en cuál parte.",
  },
  {
    id: "presencia_online",
    /** Para las fichas del celular, donde no cabe el título. */
    corto: "Por fuera",
    titulo: "Un cliente nuevo no te encuentra, o no se anima",
    resumen: "Lo que ve por fuera no corresponde a lo que eres por dentro.",
  },
  {
    id: "sin_trazabilidad",
    /** Para las fichas del celular, donde no cabe el título. */
    corto: "Sin rastro",
    titulo: "No puedes seguir una venta de principio a fin",
    resumen: "Cuando algo se pierde, nadie sabe en qué punto fue.",
  },
  {
    id: "atencion_cliente",
    /** Para las fichas del celular, donde no cabe el título. */
    corto: "Atención",
    titulo: "Contestar te quita el tiempo de operar",
    resumen: "Las mismas preguntas, todos los días, a todas horas.",
  },
] as const

export type DolorId = (typeof DOLORES)[number]["id"]

/** Seis problemas, seis rumbos repartidos en la rosa: 000°, 060°… 300°. */
export function rumboDe(i: number): string {
  return `${String(i * 60).padStart(3, "0")}°`
}

// ── PIEZAS ──
// `servicio`, `tarda` y `recibes` salen del catálogo real; `recibes` se acorta
// a tres líneas en el idioma del dueño. `industrias` dice para quién está
// escrita hoy, sin prometer que aplica a todos.

export interface Pieza {
  id: string
  dolor: DolorId
  /** Nombre en el idioma del dueño, no el del catálogo. */
  nombre: string
  /** Nombre en el catálogo, para que esta página y el plan hablen de lo mismo. */
  servicio: string
  hoy: string
  conEsto: string
  /** Lo que pasa, concreto. `quien` etiqueta la línea; vacío para una nota del sistema. */
  caso: { quien: string; texto: string }[]
  recibes: string[]
  tarda: string
  industrias: string
}

export const PIEZAS: Pieza[] = [
  {
    id: "seguimiento-automatico",
    dolor: "procesos_manuales",
    nombre: "Seguimiento que no depende de tu memoria",
    servicio: "CRM con Seguimiento Automático",
    hoy: "Cada prospecto vive en tu cabeza, en un chat o en una libreta. El que se te olvida, se pierde.",
    conEsto:
      "Entra solo al sistema en cuanto escribe, con su fecha y su siguiente paso. Nada depende de que te acuerdes.",
    caso: [
      { quien: "Lunes 9:14", texto: "Un prospecto escribe por WhatsApp. Queda registrado con su nombre y lo que pidió." },
      { quien: "Lunes 9:15", texto: "Se le responde y queda agendado el seguimiento para el jueves." },
      { quien: "Jueves 9:00", texto: "Te aparece en la lista del día: a quién le toca y qué le dijiste la última vez." },
    ],
    recibes: [
      "Tus prospectos en un solo lugar, con su historial",
      "Captura automática desde la web y WhatsApp",
      "La lista de a quién le toca hoy",
    ],
    tarda: "2-3 semanas",
    industrias: "Servicios profesionales, inmobiliaria y tecnología",
  },
  {
    id: "numeros-en-una-pantalla",
    dolor: "falta_visibilidad",
    nombre: "Tus números en una sola pantalla",
    servicio: "Dashboard de Métricas en Tiempo Real",
    hoy: "Para saber cómo vas abres tres archivos, le preguntas a dos personas y sacas la cuenta a mano.",
    conEsto: "Abres una pantalla y está. Se actualiza sola y la ves desde el teléfono.",
    caso: [
      { quien: "Antes", texto: "«¿Cómo vamos este mes?» — «Déjame sacar el reporte y te digo mañana.»" },
      { quien: "Después", texto: "Ventas del mes, comparadas con el anterior, al abrir el teléfono." },
      { quien: "", texto: "Los datos salen de donde ya los tienes: no hay que capturarlos otra vez." },
    ],
    recibes: [
      "Un tablero con los números que tú elijas",
      "Conectado a tus fuentes, actualizado solo",
      "Desde la web y el teléfono, con exportación",
    ],
    tarda: "2-4 semanas",
    industrias: "Servicios, retail, restaurante, tecnología, manufactura y logística",
  },
  {
    id: "carritos-abandonados",
    dolor: "ventas_estancadas",
    nombre: "Recuperar al que ya casi te compraba",
    servicio: "Recuperación de Carritos Abandonados",
    hoy: "Llenan el carrito, no terminan y ahí se acaba. No te enteras y no vuelves a saber de ellos.",
    conEsto: "Se detecta solo y se les escribe. Sin que tú revises nada.",
    caso: [
      { quien: "20:41", texto: "Deja dos productos en el carrito y cierra la página." },
      { quien: "21:41", texto: "Le llega un mensaje: «se te quedó esto, aquí lo retomas»." },
      { quien: "Al día siguiente", texto: "Si no volvió, recibe un segundo mensaje. Si volvió, ya no se le insiste." },
    ],
    recibes: [
      "Detección automática de quien no terminó",
      "Una secuencia de tres mensajes por WhatsApp y correo",
      "El tablero de cuántos volvieron",
    ],
    tarda: "1-2 semanas",
    industrias: "Retail y tiendas en línea",
  },
  {
    id: "resenas",
    dolor: "presencia_online",
    nombre: "Reseñas que llegan sin que las pidas tú",
    servicio: "Gestión Automática de Reseñas",
    hoy: "Pides reseñas cuando te acuerdas, que es casi nunca. Las malas las ves tarde.",
    conEsto: "Se pide sola después de cada venta, y una mala te avisa el mismo día.",
    caso: [
      { quien: "Sábado", texto: "Un cliente consume y se va contento." },
      { quien: "Domingo", texto: "Le llega la invitación a dejar su reseña, con el enlace directo." },
      { quien: "Cuando llega una mala", texto: "Te avisa a ti primero, para que respondas antes de que la lean los demás." },
    ],
    recibes: [
      "La solicitud de reseña después de cada venta",
      "Aviso inmediato de las reseñas negativas",
      "El tablero de cómo va tu reputación",
    ],
    tarda: "1 semana",
    industrias: "Restaurante y negocios de local",
  },
  {
    id: "inventario-multicanal",
    dolor: "sin_trazabilidad",
    nombre: "Un solo inventario para todos tus canales",
    servicio: "Sincronización de Inventario Multicanal",
    hoy: "Vendes en tienda, en línea y por mensaje. Cada canal tiene su número y ninguno es el bueno.",
    conEsto: "Un solo número, actualizado en los tres. Se vende donde se venda, baja igual.",
    caso: [
      { quien: "11:02", texto: "Se vende la última pieza en el mostrador." },
      { quien: "11:02", texto: "Deja de aparecer disponible en la tienda en línea." },
      { quien: "Cuando el stock baja", texto: "Te avisa antes de quedarte sin nada que vender." },
    ],
    recibes: [
      "Tus canales de venta conectados entre sí",
      "Existencias que se actualizan solas",
      "Alertas de inventario bajo y reporte por canal",
    ],
    tarda: "3-4 semanas",
    industrias: "Retail con más de un canal de venta",
  },
  {
    id: "agente-whatsapp",
    dolor: "atencion_cliente",
    nombre: "Alguien que contesta cuando tú no puedes",
    servicio: "Agente AI para WhatsApp",
    hoy: "Contestas lo mismo veinte veces al día, y lo que llega de noche se queda sin respuesta hasta mañana.",
    conEsto:
      "Responde con tu información y toma el pedido o la reserva. Lo que no sabe, te lo pasa a ti.",
    caso: [
      { quien: "Cliente, 23:40", texto: "«¿Tienen mesa para 4 mañana a las 9?»" },
      { quien: "Respuesta, 23:40", texto: "«Sí. Te aparto la de 9:00 a nombre de quién.» Queda agendada." },
      { quien: "", texto: "Si pregunta algo fuera de lo que sabe, te lo deja marcado para que contestes tú." },
    ],
    recibes: [
      "Un agente con tu carta, tus horarios y tus reglas",
      "Conectado a tu WhatsApp de negocio",
      "El panel para ver qué se está contestando",
    ],
    tarda: "1-2 semanas",
    industrias: "Restaurante y negocios que atienden por WhatsApp",
  },
]

// ── CIERRE ──

export const CIERRE = {
  title: "La pregunta no es cuál comprar. Es cuál te toca.",
  subtitle:
    "El diagnóstico cruza lo que nos cuentas con lo que vemos por fuera y te dice por dónde empezar. Y qué dejar para después.",
  cta: "Empezar mi diagnóstico gratis",
  nota: "Gratis, sin tarjeta y sin llamadas de venta.",
} as const
