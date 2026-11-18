import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { VISITA_ITEMS } from "@/lib/visitas/items"
import type { Criterios } from "@/lib/visitas/puntaje"
import type { CapturaSubida, EvidenciaCriterio } from "@/lib/visitas/agente-resultado"

/**
 * Publicar una visita = congelar su diagnóstico en un documento autocontenido
 * que la página pública sirve tal cual, sin recalcular nada.
 *
 * Por qué congelarlo: `VISITA_ITEMS` cambia cuando cambia la herramienta de
 * visita (lo dice su propio comentario), y la fórmula de veredicto puede
 * afinarse. Si la página pública derivara en vivo, un enlace mandado hace
 * meses empezaría a decir algo distinto de lo que el negocio leyó, o se
 * rompería. Aquí se guardan ya resueltas las líneas de cada criterio, así que
 * el documento sobrevive a cualquier cambio posterior del sistema.
 *
 * `VERSION_PUBLICACION` elige renderizador en la página pública, igual que
 * `Lead.pipeline_version` en el resultado del wizard: cuando el diseño cambie
 * de forma incompatible se sube el número y se deja el renderizador viejo para
 * los documentos viejos.
 *
 * Vive en `lib/` a propósito: hoy lo llama el admin al aprobar, y mañana lo
 * puede llamar el agente al terminar una visita, sin duplicar lógica.
 */

export const VERSION_PUBLICACION = 1

export interface CriterioPublicado {
  id: string
  titulo: string
  eje: string
  /** La línea de la tarjeta ya resuelta; no se vuelve a derivar nunca. */
  linea: string
  tono: string
  evidencia: { url: string | null; nota: string | null; captura: string | null } | null
}

export interface CapturaPublicada {
  criterio: string | null
  titulo: string | null
  url: string
  nombre: string
}

export interface VisitaPublicada {
  version: number
  publicado_at: string
  negocio: {
    nombre: string
    ciudad: string | null
    giro: string | null
    vende: string | null
    url: string | null
    red: string | null
    competidor: string | null
  }
  veredicto: { clave: string; titulo: string }
  ejes: { enc: number; web: number; red: number }
  mensaje: string | null
  hallazgos: string[]
  sintomas: string[]
  criterios: CriterioPublicado[]
  capturas: CapturaPublicada[]
}

const ITEMS_POR_ID = new Map(VISITA_ITEMS.map((i) => [i.id, i]))

/**
 * Arma el documento. Se exporta aparte de `publicarVisita` para poder
 * previsualizarlo en el admin sin escribir nada.
 */
export function construirPublicacion(
  visita: {
    negocio: string
    ciudad: string | null
    giro: string | null
    vende: string | null
    url: string | null
    red: string | null
    competidor: string | null
    veredicto: string
    veredicto_titulo: string
    enc: number
    web: number
    red_pct: number
    mensaje: string | null
    hallazgos: string[]
    sintomas: string[]
    criterios: Prisma.JsonValue
  },
  agente: { evidencia: Prisma.JsonValue; capturas: Prisma.JsonValue } | null,
  publicadoAt = new Date(),
): VisitaPublicada {
  const criterios = (visita.criterios as unknown as Criterios | null) ?? {}
  const evidencias = (agente?.evidencia as unknown as Record<string, EvidenciaCriterio> | null) ?? {}
  const subidas = (agente?.capturas as unknown as CapturaSubida[] | null) ?? []

  // Se recorre VISITA_ITEMS y no las llaves de `criterios` para que el orden
  // del documento sea el de la visita y no el del JSON.
  const publicados: CriterioPublicado[] = []
  for (const item of VISITA_ITEMS) {
    const opcion = criterios[item.id]
    if (opcion === undefined) continue
    const elegida = item.opciones[opcion]
    if (!elegida) continue
    const ev = evidencias[item.id]
    publicados.push({
      id: item.id,
      titulo: item.titulo,
      eje: item.eje,
      linea: elegida[0],
      tono: elegida[1],
      evidencia: ev ? { url: ev.url ?? null, nota: ev.nota ?? null, captura: ev.captura ?? null } : null,
    })
  }

  return {
    version: VERSION_PUBLICACION,
    publicado_at: publicadoAt.toISOString(),
    negocio: {
      nombre: visita.negocio,
      ciudad: visita.ciudad,
      giro: visita.giro,
      vende: visita.vende,
      url: visita.url,
      red: visita.red,
      competidor: visita.competidor,
    },
    veredicto: { clave: visita.veredicto, titulo: visita.veredicto_titulo },
    ejes: { enc: visita.enc, web: visita.web, red: visita.red_pct },
    mensaje: visita.mensaje,
    hallazgos: visita.hallazgos,
    sintomas: visita.sintomas,
    criterios: publicados,
    // Las capturas viajan dentro del documento: es lo que cierra el hueco de
    // que la evidencia visual se quedaba en el admin. Los archivos viven en
    // Vercel Blob y ningún proceso los borra, porque un blob perdido deja un
    // hueco en todos los enlaces ya mandados.
    capturas: subidas.map((c) => ({
      criterio: c.criterio,
      titulo: c.criterio ? ITEMS_POR_ID.get(c.criterio)?.titulo ?? null : null,
      url: c.url,
      nombre: c.nombre,
    })),
  }
}

/**
 * Congela el diagnóstico de una visita y la deja lista para compartir.
 * Idempotente: volver a publicar reescribe el documento con lo que haya ahora,
 * y los enlaces ya mandados siguen funcionando apuntando a la versión nueva.
 */
export async function publicarVisita(visitaExternaId: string): Promise<VisitaPublicada> {
  const visita = await prisma.visitaExterna.findUnique({
    where: { id: visitaExternaId },
    include: { visita_agente: { select: { evidencia: true, capturas: true } } },
  })
  if (!visita) throw new Error(`No existe la visita ${visitaExternaId}`)

  const publicacion = construirPublicacion(visita, visita.visita_agente)
  await prisma.visitaExterna.update({
    where: { id: visitaExternaId },
    data: {
      publicado_at: new Date(publicacion.publicado_at),
      publicado_version: publicacion.version,
      publicado_json: publicacion as unknown as Prisma.InputJsonObject,
    },
  })
  return publicacion
}
