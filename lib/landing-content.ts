/**
 * Copy de la landing pública.
 *
 * Reglas de este archivo:
 * - Sólo datos serializables: sin JSX, sin componentes y sin iconos.
 *   Cada sección resuelve su propio icono a partir del `id`.
 * - Ninguna afirmación puede exceder lo que el diagnóstico entrega hoy.
 *   No se prometen cifras de retorno, resultados garantizados ni
 *   automatizaciones que todavía son manuales.
 * - Se escribe con la voz de Brújula (lib/ai/tono.ts): de tú, frases cortas,
 *   "vimos" y "te buscamos", sin palabras de consultor. Los ejemplos usan los
 *   textos reales del catálogo para que la landing prometa lo que se entrega.
 */

// ── HERO ──

export const HERO = {
  badge: "Diagnóstico gratuito · PyMEs en México",
  headline: {
    prefix: "Te buscamos como te buscaría",
    highlight: "un cliente nuevo.",
    suffix: "Y te contamos qué vimos.",
  },
  subtitle:
    "Brújula mira tu negocio como lo ve alguien que no te conoce: si te encuentra, si entiende qué vendes y si alguien le contesta. Luego te pregunta cómo vendes y atiendes hoy. Al final te dice qué arreglar primero y qué no comprar todavía.",
  primaryCta: "Empezar mi diagnóstico gratis",
  secondaryCta: "Ver qué recibes",
  trustPills: ["Gratis, sin tarjeta", "Resultado en minutos", "Sin palabras de consultor"],
} as const

// ── TARJETA DE EJEMPLO DEL HERO ──
// Es la tarjeta "Cómo te ve un cliente nuevo" con la que abre el resultado
// (components/diagnosis/presencia-exterior.tsx). Los textos son los del
// catálogo real (lib/presencia/veredicto.ts y lib/visitas/items.ts), para
// que lo que se promete en la landing sea lo que se entrega.

export const VEREDICTO_EJEMPLO = {
  eyebrow: "Cómo te ve un cliente nuevo",
  tag: "Ejemplo",
  titulo: "Fue muy difícil encontrarte.",
  frase:
    "Te encontramos, pero nos costó. Un sistema tiene paciencia; un cliente con el celular en la mano se va con el de al lado.",
  ejes: [
    { label: "¿Te encuentran?", pct: 45 },
    { label: "¿Te entienden?", pct: 30 },
    { label: "¿Estás vivo?", pct: 60 },
  ],
  hallazgos: [
    { tono: "bad", texto: "Quien busca lo que vendes sin saber tu nombre, no te encuentra." },
    { tono: "bad", texto: "Quien llega a tu sitio no tiene cómo contactarte en un clic." },
    { tono: "mid", texto: "Tu sitio no enlaza ninguna red social: no hay dónde ver si sigues activo." },
    { tono: "good", texto: "Tu ficha de Google Maps está completa." },
  ],
  noLabel: "Todavía no",
  no: "No inviertas en anuncios ni en una página nueva mientras la base esté a medias: más tráfico a una puerta mal señalizada no vende más.",
  disclaimer: "Ejemplo con la estructura real del resultado.",
} as const

export type VeredictoTono = (typeof VEREDICTO_EJEMPLO)["hallazgos"][number]["tono"]

// ── QUÉ REVISAMOS ──
// Los tres ejes del veredicto (EJE_LABEL en lib/presencia/veredicto.ts), con
// lo que Brújula puede verificar hoy en cada uno. Cada escena se ilustra en
// components/landing/escenas.tsx a partir de su `id`.

export const REVISAMOS = {
  id: "que-revisamos",
  eyebrow: "Qué revisamos",
  title: "Tres cosas que un cliente nuevo decide en un minuto.",
  description:
    "Antes de preguntarte nada, hacemos lo que haría alguien que te necesita hoy y no te conoce.",
  escenas: [
    {
      id: "encuentran",
      pregunta: "¿Te encuentran?",
      texto:
        "Te buscamos en Google por tu nombre y por lo que vendes, como si estuviéramos a tres cuadras. Si no apareces en la primera página, para ese cliente no existes.",
    },
    {
      id: "entienden",
      pregunta: "¿Te entienden?",
      texto:
        "Entramos a tu sitio desde un celular. En diez segundos tiene que quedar claro qué vendes y cómo escribirte en un clic. Si no, el cliente cierra la pestaña.",
    },
    {
      id: "vivo",
      pregunta: "¿Estás vivo?",
      texto:
        "Miramos si tu última reseña es reciente, si tu sitio dice algo de este año y si desde ahí se llega a tus redes. Un negocio que no se mueve parece cerrado.",
    },
  ],
  luego: {
    titulo: "Luego te preguntamos a ti.",
    texto:
      "Lo de fuera es la mitad. La otra mitad la sabes tú: cómo llegan tus clientes, quién les da seguimiento, cómo cobras. Son unas cuantas preguntas, en tus palabras, y cambian según tu giro.",
  },
} as const

export type EscenaId = (typeof REVISAMOS)["escenas"][number]["id"]

// ── LO QUE RECIBES ──
// Anatomía del resultado (components/diagnosis/v2-diagnosis-summary.tsx):
// lo que vimos con su evidencia, por qué te pasa, qué hacer y en qué orden,
// y lo que no pudimos ver. El ejemplo es una muestra, no un cliente.

export const RECIBES = {
  id: "lo-que-recibes",
  eyebrow: "Lo que recibes",
  title: "Un diagnóstico que se lee en cinco minutos y se entiende a la primera.",
  description: "Sin gráficas de consultor. Lo que vimos, por qué te pasa y qué hacer primero.",
  vimos: {
    label: "Lo que vimos",
    items: [
      {
        texto: "Los prospectos se te enfrían sin que nadie lo note.",
        evidencia: "Nos contaste: «me escriben por WhatsApp y ahí se queda todo».",
      },
      {
        texto: "Quien llega a tu sitio no tiene cómo escribirte.",
        evidencia: "Vimos en tu sitio: sin botón de WhatsApp ni formulario.",
      },
      {
        texto: "Cobras distinto por lo mismo.",
        evidencia: "Nos contaste: «cada cotización la armo desde cero».",
      },
    ],
  },
  porque: {
    label: "Por qué te pasa",
    titulo: "Tu negocio funciona porque tú te acuerdas de todo.",
    texto:
      "Cada prospecto vive en tu cabeza o en un chat. El día que se te olvide uno, no hay red. A ese ritmo, lo normal es que se te vayan dos o tres al mes sin que lo notes.",
  },
  plan: {
    label: "Qué hacer",
    pasos: [
      {
        horizonte: "Primero",
        estado: "ahora",
        texto: "Apunta cada prospecto en un solo lugar y decide quién le da seguimiento y cuándo.",
        medida: "Cuántos prospectos recibieron respuesta el mismo día.",
      },
      {
        horizonte: "Después",
        estado: "despues",
        texto: "Pon un botón de WhatsApp en tu sitio que llegue a esa misma lista.",
        medida: "Cuando la lista ya se use a diario.",
      },
      {
        horizonte: "Todavía no",
        estado: "no",
        texto: "Un CRM con automatizaciones: hoy sumaría costo sin resolver el seguimiento básico.",
        medida: null,
      },
    ],
  },
  faltante: {
    label: "Lo que no pudimos ver",
    texto:
      "Cuántos prospectos recibes por semana y cuántos terminan en venta. Eso no lo inventamos: lo sabremos cuando lo midas dos semanas.",
  },
  nota: "Si con lo que nos diste no alcanza para afirmar algo, te lo decimos. No fabricamos certeza para que suene mejor.",
  disclaimer: "Ejemplo con la estructura real del resultado.",
} as const

export type PlanEstado = (typeof RECIBES)["plan"]["pasos"][number]["estado"]

// ── LO QUE NO TE VAMOS A DECIR ──
// Los "Todavía no" reales de cada veredicto (VERDICTS.no en
// lib/presencia/veredicto.ts), resumidos.

export const TODAVIA_NO = {
  eyebrow: "Lo que no te vamos a decir",
  title: "También te decimos qué no comprar.",
  description:
    "El diagnóstico no depende de lo que vendemos. Si lo que te frena se arregla con lo que ya tienes, eso es lo que te decimos.",
  tachados: [
    {
      consejo: "Cómprate un CRM",
      porque:
        "No compres un CRM ni contrates una agencia mientras el punto donde se rompe (contacto inmediato, contenido vigente, reseñas sin responder) siga ahí. Arreglarlo vale más que cualquier herramienta nueva.",
    },
    {
      consejo: "Mete anuncios",
      porque:
        "No pagues anuncios mientras la base esté a medias. Más tráfico a una puerta mal señalizada no vende más.",
    },
    {
      consejo: "Haz una página nueva",
      porque:
        "No pagues una página web todavía si no apareces en Google. Lo primero es existir donde ya te buscan: ficha de Maps completa y 10 reseñas. Cuesta cero y se hace en una semana.",
    },
  ],
} as const

// ── CÓMO FUNCIONA ──

export const COMO_FUNCIONA = {
  id: "como-funciona",
  eyebrow: "Cómo funciona",
  title: "Cinco minutos. Sin preparar nada.",
  pasos: [
    {
      id: "datos",
      tiempo: "1 minuto",
      titulo: "Nos dices quién eres",
      texto: "Tu nombre, tu correo y, si tienes, la dirección de tu sitio.",
    },
    {
      id: "preguntas",
      tiempo: "5 minutos",
      titulo: "Nos cuentas cómo vendes hoy",
      texto: "Cómo llegan tus clientes, quién los atiende, cómo cobras. Las preguntas cambian según tu giro.",
    },
    {
      id: "resultado",
      tiempo: "Al terminar",
      titulo: "Te lo contamos",
      texto: "Te buscamos por fuera, cruzamos todo y te lo decimos en tus palabras. Te llega al correo y queda en un enlace tuyo.",
    },
  ],
  despues: "Después tú decides: lo haces por tu cuenta o platicamos 20 minutos.",
  gratis: ["Gratis", "Sin tarjeta", "Sin llamadas de venta"],
  cta: "Empezar mi diagnóstico gratis",
} as const

export type PasoId = (typeof COMO_FUNCIONA)["pasos"][number]["id"]

// ── FAQ ──

export const FAQ_BADGE = "Preguntas frecuentes"
export const FAQ_TITLE = "Antes de empezar"
export const FAQ_SUBTITLE = "Lo importante, sin letra chiquita."

export const FAQ: {
  question: string
  answer: string
}[] = [
  {
    question: "¿De verdad es gratis?",
    answer:
      "Sí. No pedimos tarjeta ni hay prueba de 30 días. Sólo un correo para mandarte el resultado. Con eso puedes hacer la ruta por tu cuenta; si quieres que te ayudemos, lo platicamos después.",
  },
  {
    question: "¿Tengo que saber de tecnología?",
    answer:
      "No. Te preguntamos cómo vendes, cómo cobras y quién atiende. El resultado está escrito con esas mismas palabras.",
  },
  {
    question: "¿Sirve para mi giro?",
    answer:
      "Las preguntas cambian según tu giro, tu tamaño y lo que ya usas. Y si con lo que nos diste no alcanza para afirmar algo, te lo decimos en vez de inventarlo.",
  },
  {
    question: "¿Cuánto tarda?",
    answer:
      "Unos cinco minutos de preguntas. No necesitas preparar nada: basta con saber cómo funciona hoy tu negocio y contestar con honestidad.",
  },
  {
    question: "¿Qué me llega al final?",
    answer:
      "Cómo te ve un cliente nuevo, lo que vimos con su evidencia, por qué te pasa y qué hacer primero, después y todavía no. Te llega al correo y queda en un enlace tuyo.",
  },
  {
    question: "¿Me van a querer vender algo?",
    answer:
      "El diagnóstico no depende de lo que vendemos. Primero te decimos qué te frena y qué hacer. Si algo de eso lo hacemos nosotros, te lo mostramos aparte y tú decides.",
  },
  {
    question: "¿Qué pasa con mis datos?",
    answer:
      "Los usamos para armar tu diagnóstico y, sólo si nos lo pides, para ayudarte después. No los vendemos. El aviso de privacidad tiene el detalle.",
  },
]

// ── CTA FINAL ──

export const FINAL_CTA = {
  title: "Tu negocio ya da señales. Vamos a verlas.",
  subtitle: "Cinco minutos de preguntas y te decimos qué arreglar primero, y qué no comprar todavía.",
  cta: "Empezar mi diagnóstico gratis",
} as const

// ── RUTAS ──

export const DIAGNOSTIC_PATH = "/diagnostico"
