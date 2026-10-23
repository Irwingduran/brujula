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
  // Lo de "gratis y sin tarjeta" vive aquí y no en viñetas bajo los botones:
  // el hero se queda en cuatro piezas (etiqueta, título, subtítulo, botones).
  badge: "Gratis y sin tarjeta · Para pymes en México",
  headline: {
    prefix: "Te decimos",
    highlight: "qué arreglar primero",
    suffix: "y qué no comprar todavía.",
  },
  // Máximo ~20 palabras: el detalle de qué preguntamos lo cuenta la ilustración.
  subtitle:
    "Nos cuentas cómo vendes, te buscamos como un cliente nuevo y cruzamos las dos cosas para decirte por dónde empezar.",
  primaryCta: "Empezar mi diagnóstico gratis",
  secondaryCta: "Ver qué recibes",
} as const

// ── INSTRUMENTO DEL HERO ──
// Demo del producto: cada caso junta las dos mitades del diagnóstico con el
// mismo peso (lo que nos cuentas + lo que vemos por fuera), la brújula las
// cruza y da un rumbo, y sale el plan. Avanza solo, con pausa.
// Dos casos nacen adentro y uno afuera, como el producto: empieza por dentro.
// Ningún plan es inventado:
// - "seguimiento" es el ejemplo de RECIBES (abajo): misma cita, misma
//   evidencia del sitio y mismo plan.
// - "clientes" usa el veredicto VERDICTS.bien de lib/presencia/veredicto.ts
//   ("se te ve bien, la pregunta es qué pasa después"; su "no": recompra,
//   que primero se mide y luego se compra) y las acciones
//   implementar_crm_basico (registrar clientes), solicitar_resenas_activamente
//   e implementar_programa_lealtad de lib/diagnostico/actions-catalog.ts.
// - "google" resume VERDICTS.invisible (titulo y no).
// Las citas son ejemplos de cómo responde un dueño, no de un cliente real.
// `angulo` es hacia dónde apunta la aguja, en grados desde el norte.

export const HERO_INSTRUMENTO = {
  dentroLabel: "Nos cuentas",
  fueraLabel: "Vemos por fuera",
  rumboLabel: "Rumbo",
  planLabel: "Tu plan",
  pausar: "Pausar ejemplos",
  reanudar: "Reanudar ejemplos",
  casos: [
    {
      id: "seguimiento",
      tema: "Seguimiento",
      dentro: "Me escriben por WhatsApp y ahí se queda todo.",
      fuera: "En tu sitio no hay botón de WhatsApp ni formulario.",
      rumbo: "Orden en tu seguimiento",
      angulo: -38,
      primero: "Apunta cada prospecto en un solo lugar y decide quién le da seguimiento.",
      despues: "Pon un botón de WhatsApp en tu sitio que llegue a esa misma lista.",
      no: { tachado: "Un CRM con automatizaciones", razon: "hoy sumaría costo sin resolver el seguimiento básico." },
    },
    {
      id: "clientes",
      tema: "Clientes",
      dentro: "Me compran una vez y no vuelvo a saber de ellos.",
      fuera: "Por fuera te ves bien: lo que falla pasa después de vender.",
      rumbo: "Que tus clientes regresen",
      angulo: 118,
      primero: "Guarda el nombre y el contacto de cada cliente que te compra.",
      despues: "Al terminar cada venta, pide una reseña y pregunta cómo le fue.",
      no: { tachado: "Un programa de lealtad", razon: "primero mide cuántos clientes regresan solos." },
    },
    {
      id: "google",
      tema: "Google",
      dentro: "Casi todos mis clientes llegan por recomendación.",
      fuera: "No te encontramos en Google.",
      rumbo: "Existir donde ya te buscan",
      angulo: 48,
      primero: "Completa tu ficha de Google Maps.",
      despues: "Junta tus primeras 10 reseñas. Cuesta cero y se hace en una semana.",
      no: { tachado: "Una página web o anuncios", razon: "lo primero es existir donde ya te buscan." },
    },
  ],
  disclaimer: "Ejemplos con la estructura real del resultado. El tuyo sale de tus respuestas.",
} as const

export type CasoHero = (typeof HERO_INSTRUMENTO)["casos"][number]

// ── QUÉ REVISAMOS ──
// Las dos mitades del diagnóstico, en el orden real del producto: primero lo
// que nos cuenta el dueño (la base) y luego la mirada de fuera (los tres ejes
// de EJE_LABEL en lib/presencia/veredicto.ts, el complemento). Cada tema y
// cada escena se ilustran en components/landing/escenas.tsx por su `id`.

export const REVISAMOS = {
  id: "que-revisamos",
  title: "El diagnóstico empieza por dentro.",
  description:
    "Cómo vendes, quién da seguimiento, cómo cobras: eso nos lo cuentas tú. Lo de fuera lo revisamos nosotros, como lo haría un cliente nuevo, y cruzamos las dos cosas.",
  dentro: {
    titulo: "Lo que nos cuentas tú",
    texto: "Unas cuantas preguntas, en tus palabras. Cambian según tu giro y son la base del diagnóstico.",
    temas: [
      {
        id: "llegan",
        pregunta: "¿Cómo te llegan clientes?",
        texto:
          "Recomendados, WhatsApp, los que pasan por la puerta. Te preguntamos por dónde te llegan de verdad, porque cada camino se cuida distinto.",
      },
      {
        id: "seguimiento",
        pregunta: "¿Quién les da seguimiento?",
        texto:
          "Un prospecto que escribe y no recibe respuesta ese día se enfría. Te preguntamos quién responde, cuándo y dónde queda apuntado.",
      },
      {
        id: "cobras",
        pregunta: "¿Cómo cotizas y cobras?",
        texto:
          "Si cada cotización se arma desde cero, cada una sale distinta. Te preguntamos cómo pones precio, para ver dónde se te va dinero.",
      },
    ],
  },
  fuera: {
    titulo: "Lo que revisamos nosotros",
    texto: "Tres cosas que alguien que te necesita hoy y no te conoce decide en un minuto.",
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
  },
} as const

export type TemaId = (typeof REVISAMOS)["dentro"]["temas"][number]["id"]
export type EscenaId = (typeof REVISAMOS)["fuera"]["escenas"][number]["id"]

// ── LO QUE RECIBES ──
// Anatomía del resultado (components/diagnosis/v2-diagnosis-summary.tsx):
// lo que vimos con su evidencia, por qué te pasa, qué hacer y en qué orden,
// y lo que no pudimos ver. El ejemplo es una muestra, no un cliente.

export const RECIBES = {
  id: "lo-que-recibes",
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
  title: "También te decimos qué no comprar.",
  description:
    "Brújula apunta a lo que te frena, no a lo que vendemos. Si se arregla con lo que ya tienes, eso es lo que te decimos.",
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
  title: "Unos seis minutos, sin preparar nada.",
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
  despues:
    "Después tú decides: hazlo tú, platícalo con un experto o pide tu propuesta. Cotizamos sólo lo que tu plan marca, sin costos operativos de agencia.",
  gratis: ["Gratis", "Sin tarjeta", "Sin llamadas de venta"],
  cta: "Empezar mi diagnóstico gratis",
} as const

export type PasoId = (typeof COMO_FUNCIONA)["pasos"][number]["id"]

// ── FAQ ──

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
    question: "¿Para quién es Brújula? ¿Y para quién no?",
    answer:
      "Para pymes en México que ya venden y quieren orden: el taller, la ferretería, el despacho, quien fabrica o da servicio. No es para ti si tu negocio todavía no arranca, porque el diagnóstico pregunta cómo vendes hoy. Y si lo que buscas es que alguien te dé la razón para comprar una herramienta, tampoco: a veces te vamos a decir que no la compres.",
  },
  {
    question: "¿Cuánto tarda?",
    answer:
      "Unos cinco minutos de preguntas. No necesitas preparar nada: basta con saber cómo funciona hoy tu negocio y contestar con honestidad.",
  },
  {
    question: "¿Qué me llega al final?",
    answer:
      "Lo que vimos con su evidencia, por qué te pasa y qué hacer primero, después y todavía no. También cómo te ve un cliente nuevo. Te llega al correo y queda en un enlace tuyo.",
  },
  {
    question: "¿Y si necesito que alguien lo haga por mí?",
    answer:
      "Lo platicas con un experto en una llamada de 20 minutos y te mandamos una propuesta que sale de tu plan: lo que hace falta arreglar, con su precio. Pagas por ese trabajo, no una iguala mensual de agencia. Y lo que tu plan marca como «todavía no», tampoco te lo vamos a cotizar.",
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

// ── QUIÉN ESTÁ DETRÁS ──
// Antes vivía como la pregunta 9 del FAQ; aquí se ve con nombre y cara.
// `foto` apunta a un archivo de public/; mientras sea null se muestra la
// inicial en su lugar. No se le pone cargo ni trayectoria que no esté dicha.

export const DETRAS: {
  titulo: string
  texto: string
  nombre: string
  foto: string | null
  contacto: { texto: string; correo: string }
} = {
  titulo: "Detrás de Brújula hay una persona.",
  texto:
    "Soy Irwing. Quiero que digitalizar una pyme en México sea lo normal, no un lujo: negocios que no dependan de la memoria del dueño ni de herramientas compradas al azar. El diagnóstico es la primera pieza.",
  nombre: "Irwing",
  foto: null,
  contacto: { texto: "Escríbeme directo", correo: "hola@somosbrujula.com.mx" },
}

// ── CTA FINAL ──

export const FINAL_CTA = {
  title: "Tu negocio ya da señales. Brújula te dice hacia dónde apuntan.",
  subtitle: "Cinco minutos de preguntas y te decimos qué arreglar primero, y qué no comprar todavía.",
  cta: "Empezar mi diagnóstico gratis",
} as const

// ── RUTAS ──

export const DIAGNOSTIC_PATH = "/diagnostico"
