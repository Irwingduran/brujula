import type { PresenciaAnalysis, WebsiteAnalysis } from "@/lib/ai/contracts"

/**
 * Veredicto de "presencia exterior": cómo se ve el negocio para un cliente
 * nuevo que lo busca en Google y entra a su sitio. Es la versión automatizable
 * de la tarjeta de visita de la expo (brujula-expo/visita.html): mismos ejes,
 * mismos umbrales y mismos textos, pero sólo con criterios que se pueden
 * verificar desde datos (Places API + señales del HTML), no a ojo.
 *
 * Función pura: se puede recalcular sobre lo guardado en contexto_externo_json.
 */

export type PresenciaEje = "enc" | "web" | "vivo"
export type PresenciaTono = "bad" | "mid" | "good"
export type PresenciaVeredictoKey = "invisible" | "dificil" | "pero" | "bien" | "sin_datos"

export interface PresenciaHallazgo {
  id: string
  eje: PresenciaEje | "coh"
  texto: string
  tono: PresenciaTono
}

export interface PresenciaVeredicto {
  key: PresenciaVeredictoKey
  titulo: string
  frase: string
  no: string
  /** Porcentaje 0–100 por eje; null cuando no hubo nada verificable en ese eje. */
  ejes: Record<PresenciaEje, number | null>
  hallazgos: PresenciaHallazgo[]
  sintomaIds: string[]
  alerta: boolean
  /** Cuántos criterios se pudieron verificar (para saber qué tan sólido es). */
  verificados: number
}

export const EJE_LABEL: Record<PresenciaEje, string> = {
  enc: "¿Te encuentran?",
  web: "¿Te entienden?",
  vivo: "¿Estás vivo?",
}

export const VERDICTS: Record<Exclude<PresenciaVeredictoKey, "sin_datos">, { titulo: string; frase: string; no: string }> = {
  invisible: {
    titulo: "No te encontramos.",
    frase:
      "Brújula te buscó en Google como te buscaría un cliente nuevo, y no apareciste. Existes para quien ya te conoce; para quien te necesita hoy, no.",
    no: "No pagues una página web ni anuncios todavía. Lo primero es existir donde ya te buscan: ficha de Google Maps completa y 10 reseñas. Cuesta cero y se hace en una semana.",
  },
  dificil: {
    titulo: "Fue muy difícil encontrarte.",
    frase:
      "Te encontramos, pero nos costó. Un sistema tiene paciencia; un cliente con el celular en la mano se va con el de al lado.",
    no: "No inviertas en anuncios ni en una página nueva mientras la base (Google Maps completo, reseñas recientes, datos consistentes) esté a medias: más tráfico a una puerta mal señalizada no vende más.",
  },
  pero: {
    titulo: "Felicidades, peeero…",
    frase:
      "Te encontramos y por fuera te ves bien. Peeero: cuando quisimos entender qué vendes, contactarte o ver si estabas activo, se rompió justo aquí →",
    no: "No compres un CRM ni contrates una agencia todavía: con lo que ya tienes, arreglar el punto donde se rompe (contacto inmediato, contenido vigente, responder reseñas) vale más que cualquier herramienta nueva.",
  },
  bien: {
    titulo: "Se te ve bien. La pregunta es qué pasa después.",
    frase:
      "Por fuera estás mejor que la mayoría de los negocios que revisamos. Lo que no se ve desde fuera es lo que ocurre cuando alguien te escribe, cotiza y no compra. Eso es lo que revisa el resto del diagnóstico.",
    no: "No te vendemos nada por presencia: la oportunidad aquí está en seguimiento y recompra, y eso primero se mide, luego se compra.",
  },
}

interface Criterio {
  id: string
  eje: PresenciaEje | "coh"
  pts: number
  max: number
  tono: PresenciaTono
  texto: string
}

const hostOf = (value?: string | null): string | null => {
  if (!value) return null
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`)
    return url.hostname.replace(/^www\./, "").toLowerCase()
  } catch {
    return null
  }
}

export interface PresenciaVeredictoInput {
  presencia?: PresenciaAnalysis | null
  website?: WebsiteAnalysis | null
  url_sitio?: string | null
  now?: Date
}

export function calcularVeredicto(input: PresenciaVeredictoInput): PresenciaVeredicto | null {
  const google = input.presencia?.google
  const googleOk = google && google.status !== "no_disponible"
  const website = input.website && !input.website.error ? input.website : null
  const tieneSitio = Boolean(input.url_sitio?.trim() || website?.url)
  const senales = website?.senales
  const now = input.now ?? new Date()

  // Sin Google ni sitio verificable no hay nada que decir desde fuera.
  if (!googleOk && !website) return null

  const c: Criterio[] = []
  const add = (id: string, eje: Criterio["eje"], pts: number, max: number, tono: PresenciaTono, texto: string) =>
    c.push({ id, eje, pts, max, tono, texto })

  // ── ¿Te encuentran? ──────────────────────────────────────────────
  if (googleOk && google) {
    const encontrado = google.status === "encontrado"
    add(
      "g_nombre",
      "enc",
      encontrado ? 3 : 0,
      3,
      encontrado ? "good" : "bad",
      encontrado
        ? "Buscando tu nombre en Google apareces."
        : "Buscando tu nombre en Google no apareces: no existes para quien te busca por nombre.",
    )

    const busqueda = input.presencia?.busqueda
    if (busqueda && busqueda.aparece !== null) {
      add(
        "g_vende",
        "enc",
        busqueda.aparece ? 2 : 0,
        2,
        busqueda.aparece ? "good" : "bad",
        busqueda.aparece
          ? `Apareces cuando alguien busca "${busqueda.consulta}" sin conocerte${busqueda.posicion ? ` (lugar ${busqueda.posicion})` : ""}.`
          : `Quien busca "${busqueda.consulta}" sin saber tu nombre no te encuentra${
              busqueda.competidores.length ? `; encuentra a ${busqueda.competidores.map((x) => x.nombre).slice(0, 2).join(" y ")}` : ""
            }.`,
      )
    }

    if (!encontrado) {
      add("m_ficha", "enc", 0, 3, "bad", "No tienes ficha en Google Maps: no existes para quien busca cerca.")
    } else {
      const faltan = [
        !google.telefono && "teléfono",
        !google.tiene_horario && "horario",
        !google.tiene_fotos && "fotos",
        !google.categoria && "categoría",
      ].filter((x): x is string => Boolean(x))
      const completa = faltan.length === 0
      add(
        "m_ficha",
        "enc",
        completa ? 3 : 1,
        3,
        completa ? "good" : "mid",
        completa ? "Tu ficha de Google Maps está completa." : `Tu ficha de Google Maps está incompleta: falta ${faltan.join(", ")}.`,
      )

      const total = google.total_resenas ?? 0
      add(
        "m_resenas",
        "enc",
        total === 0 ? 0 : total < 10 ? 1 : 2,
        2,
        total === 0 ? "bad" : total < 10 ? "mid" : "good",
        total === 0
          ? "No tienes reseñas en Google: un desconocido no tiene razón para confiar."
          : total < 10
            ? `Tienes ${total} reseña${total === 1 ? "" : "s"}; todavía no pesan frente a un competidor.`
            : `Tienes ${total} reseñas en Google.`,
      )

      if (typeof google.rating === "number" && total >= 3 && google.rating < 4) {
        add("m_rating", "enc", -2, 0, "bad", `Tu calificación en Google es ${google.rating.toFixed(1)} y eso lo ve todo el que te busca.`)
      }
    }
  }

  // ── ¿Te entienden? (sitio web) ────────────────────────────────────
  if (!tieneSitio) {
    add("w_tiene", "web", 0, 2, "bad", "No tienes sitio web; todo depende de redes o de que te conozcan.")
  } else if (website) {
    add("w_tiene", "web", 2, 2, "good", "Tienes sitio web.")

    if (senales) {
      const movil = senales.viewport_movil !== false && senales.https !== false
      add(
        "w_movil",
        "web",
        movil ? 1 : 0,
        1,
        movil ? "good" : "bad",
        movil
          ? "Tu sitio carga con candado y está preparado para celular."
          : senales.https === false
            ? "Tu sitio marca 'no seguro' (sin https): el navegador lo advierte antes de entrar."
            : "Tu sitio no está preparado para celular, que es desde donde te buscan.",
      )

      const contacto = senales.contacto_inmediato || website.tiene_formulario_contacto === true
      add(
        "w_contacto",
        "web",
        contacto ? 2 : 0,
        2,
        contacto ? "good" : "bad",
        contacto
          ? senales.whatsapp
            ? "Tu sitio tiene WhatsApp a un clic."
            : "Tu sitio tiene contacto inmediato."
          : "Quien llega a tu sitio no tiene cómo contactarte en un clic (sin WhatsApp, teléfono clicable ni formulario).",
      )

      add(
        "w_mide",
        "web",
        senales.mide ? 1 : 0,
        1,
        senales.mide ? "good" : "bad",
        senales.mide
          ? "Tu sitio mide visitas."
          : "Tu sitio no mide nada: no sabes quién entra, de dónde viene ni qué hace.",
      )
    } else if (website.tiene_formulario_contacto !== undefined) {
      const contacto = website.tiene_formulario_contacto
      add(
        "w_contacto",
        "web",
        contacto ? 2 : 0,
        2,
        contacto ? "good" : "bad",
        contacto ? "Tu sitio tiene formulario de contacto." : "Quien llega a tu sitio no tiene cómo contactarte en un clic.",
      )
    }

    if (website.tiene_ecommerce !== undefined) {
      add(
        "w_compra",
        "web",
        website.tiene_ecommerce ? 1 : 0,
        1,
        website.tiene_ecommerce ? "good" : "mid",
        website.tiene_ecommerce ? "Se puede cotizar o comprar en línea." : "Toda venta pasa por una persona; nada se cotiza solo.",
      )
    }
  }

  // ── ¿Estás vivo? ─────────────────────────────────────────────────
  if (googleOk && google?.status === "encontrado" && google.resena_reciente !== null && google.resena_reciente !== undefined) {
    add(
      "v_resena",
      "vivo",
      google.resena_reciente ? 2 : 0,
      2,
      google.resena_reciente ? "good" : "bad",
      google.resena_reciente
        ? "Tienes reseñas recientes: se nota que hay movimiento."
        : "Tu última reseña tiene más de 3 meses: para un desconocido pareces cerrado.",
    )
  }
  if (senales && senales.anio_visible) {
    const vigente = senales.anio_visible >= now.getFullYear() - 1
    add(
      "v_sitio",
      "vivo",
      vigente ? 1 : 0,
      1,
      vigente ? "good" : "bad",
      vigente ? "Tu sitio se ve al día." : `Tu sitio dice "${senales.anio_visible}" en el pie: parece abandonado.`,
    )
  }
  if (senales) {
    const redes = senales.redes_enlazadas.length > 0 || (website?.redes_sociales?.length ?? 0) > 0
    add(
      "v_redes",
      "vivo",
      redes ? 1 : 0,
      1,
      redes ? "good" : "mid",
      redes ? "Tu sitio enlaza tus redes." : "Tu sitio no enlaza ninguna red social: no hay dónde ver si sigues activo.",
    )
  }

  // ── Coherencia (no puntúa) ───────────────────────────────────────
  if (googleOk && google?.status === "encontrado" && tieneSitio) {
    const fichaHost = hostOf(google.sitio_ficha)
    const sitioHost = hostOf(input.url_sitio ?? website?.url)
    if (!fichaHost) {
      add("c_datos", "coh", 0, 0, "bad", "Tu ficha de Google no enlaza tu sitio: quien te encuentra en Maps no llega a tu página.")
    } else if (sitioHost && fichaHost !== sitioHost) {
      add("c_datos", "coh", 0, 0, "bad", `Tu ficha de Google apunta a ${fichaHost} y tú nos diste ${sitioHost}: alguien va a llegar al lugar equivocado.`)
    } else {
      add("c_datos", "coh", 0, 0, "good", "Tu ficha de Google y tu sitio coinciden.")
    }
  }

  // ── Puntajes por eje ─────────────────────────────────────────────
  const sum: Record<PresenciaEje, number> = { enc: 0, web: 0, vivo: 0 }
  const max: Record<PresenciaEje, number> = { enc: 0, web: 0, vivo: 0 }
  for (const k of c) {
    if (k.eje === "coh") continue
    sum[k.eje] += k.pts
    max[k.eje] += k.max
  }
  // Sin sitio: el eje entero vale 0 aunque no haya más criterios.
  if (!tieneSitio) {
    sum.web = 0
    max.web = 1
  }
  const ejes: Record<PresenciaEje, number | null> = {
    enc: max.enc ? Math.round((Math.max(0, sum.enc) / max.enc) * 100) : null,
    web: max.web ? Math.round((Math.max(0, sum.web) / max.web) * 100) : null,
    vivo: max.vivo ? Math.round((Math.max(0, sum.vivo) / max.vivo) * 100) : null,
  }

  // ── Veredicto (umbrales de la tarjeta; un eje sin datos no rescata ni penaliza) ──
  const by = (id: string) => c.find((k) => k.id === id)
  const alerta = Boolean(by("m_rating")) || (tieneSitio && by("w_movil")?.pts === 0) || by("c_datos")?.tono === "bad"
  const enc = ejes.enc ?? 100
  const web = ejes.web ?? 100
  const vivo = ejes.vivo ?? 100

  let key: PresenciaVeredictoKey
  if (ejes.enc === null && ejes.web === null) key = "sin_datos"
  else if (enc < 20 && web < 30 && (ejes.vivo === null || vivo < 40)) key = "invisible"
  // El eje "enc" aquí es más corto que en la tarjeta (la reseña reciente se
  // mueve a "vivo"), así que el corte sube de 50 a 60 para pesar igual.
  else if (enc < 60) key = "dificil"
  else if (web < 60 || vivo < 60 || alerta) key = "pero"
  else key = "bien"

  const orden: Record<PresenciaTono, number> = { bad: 0, mid: 1, good: 2 }
  const hallazgos: PresenciaHallazgo[] = c
    .filter((k) => k.texto)
    .sort((a, b) => orden[a.tono] - orden[b.tono])
    .map(({ id, eje, texto, tono }) => ({ id, eje, texto, tono }))

  const texto =
    key === "sin_datos"
      ? {
          titulo: "No pudimos verte desde fuera.",
          frase: "No encontramos suficiente para juzgar cómo te ve un cliente nuevo.",
          no: "",
        }
      : ejes.enc === null && key === "pero"
        ? {
            ...VERDICTS.pero,
            frase:
              "No pudimos buscarte en Google, pero sí entramos a tu sitio como lo haría un cliente nuevo. Y se rompió justo aquí →",
          }
        : VERDICTS[key]

  return {
    key,
    ...texto,
    ejes,
    hallazgos,
    sintomaIds: sintomasDesde(c, tieneSitio),
    alerta,
    verificados: c.length,
  }
}

// Criterios → síntomas del catálogo (lib/diagnostico/symptoms-catalog.ts).
// Sólo los que se pueden sostener desde fuera.
function sintomasDesde(c: Criterio[], tieneSitio: boolean): string[] {
  const ids: string[] = []
  const pts = (id: string) => c.find((k) => k.id === id)?.pts
  const no = (id: string) => pts(id) === 0
  const tiene = (id: string) => c.some((k) => k.id === id)

  // Mismo significado que el catálogo interno y que lib/visitas/puntaje.ts:
  // sin sitio y sin ficha de Google. g_nombre pertenece a sin_google_business.
  if (!tieneSitio && no("m_ficha")) ids.push("sin_presencia_digital")
  if (no("m_ficha") || no("g_vende") || no("g_nombre")) ids.push("sin_google_business")
  if (no("m_resenas")) ids.push("sin_resenas")
  else if (tiene("m_rating") || no("v_resena")) ids.push("reputacion_no_gestionada")
  if (no("v_sitio")) ids.push("presencia_desactualizada")
  if (no("w_mide")) ids.push("sin_metricas")
  if (c.find((k) => k.id === "c_datos")?.tono === "bad") ids.push("comunicacion_fragmentada")
  if (no("w_contacto")) ids.push("sin_embudo_ventas")
  return Array.from(new Set(ids)).slice(0, 5)
}

/** Resumen corto en texto para prompts del LLM y para el correo. */
export function resumirVeredicto(v: PresenciaVeredicto): string {
  const ejes = (Object.keys(EJE_LABEL) as PresenciaEje[])
    .map((k) => `${EJE_LABEL[k]} ${v.ejes[k] === null ? "sin datos" : `${v.ejes[k]}%`}`)
    .join(" · ")
  const lineas = v.hallazgos.map((h) => `- [${h.tono === "bad" ? "MAL" : h.tono === "mid" ? "REGULAR" : "BIEN"}] ${h.texto}`)
  return [`Veredicto: ${v.titulo}`, ejes, ...lineas].join("\n")
}
