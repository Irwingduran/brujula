import { prisma } from "@/lib/prisma"
import { hostDe } from "@/lib/visitas/csv"

/** De más a menos seguro; "agente" es la visita por fuera de la misma sesión del wizard. */
export type Vinculo = "codigo" | "agente" | "dominio" | "nombre" | "email" | "manual"

/** Correos genéricos: el dominio no identifica al negocio. */
const DOMINIOS_GENERICOS = new Set([
  "gmail.com", "hotmail.com", "outlook.com", "outlook.es", "yahoo.com", "yahoo.com.mx",
  "icloud.com", "live.com", "live.com.mx", "hotmail.es", "prodigy.net.mx", "me.com", "msn.com",
])

export function dominioDeCorreo(email: string | null | undefined): string | null {
  const dominio = email?.trim().toLowerCase().split("@")[1]
  if (!dominio || DOMINIOS_GENERICOS.has(dominio)) return null
  return dominio.replace(/^www\./, "")
}

interface LeadParaCruce {
  id: string
  email: string
  url_sitio: string
  visita_codigo: string | null
  nombre_negocio: string | null
  ciudad: string | null
}

interface VisitaParaCruce {
  id: string
  codigo_corto: string
  host: string | null
  negocio: string
  ciudad: string | null
}

const SELECT_LEAD = { id: true, email: true, url_sitio: true, visita_codigo: true, nombre_negocio: true, ciudad: true } as const
const SELECT_VISITA = { id: true, codigo_corto: true, host: true, negocio: true, ciudad: true } as const

// Razones sociales y muletillas que no identifican al negocio. Se aplican ya sin
// puntuación ("s a de c v", "s de r l", "sapi de cv", "s c") y sólo como palabra.
const SUFIJOS = /\b(s a de c v|s a|s de r l de c v|s de r l|sapi de cv|sapi|s c|sa de cv|grupo|cia|compania)\b/g

/**
 * Nombre de negocio o ciudad listos para comparar: minúsculas, sin acentos,
 * sin razón social ni puntuación, espacios colapsados. "Reyna Garza, S.A. de C.V."
 * y "reyna garza" son el mismo negocio; "Monterrey, N.L." y "monterrey" la misma ciudad.
 */
export function normalizar(texto: string | null | undefined): string {
  if (!texto) return ""
  return texto
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " y ")
    .replace(/[^a-z0-9ñ ]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(SUFIJOS, " ")
    .replace(/\s+/g, " ")
    .trim()
}

/** Ciudad: sólo la primera parte ("monterrey, n.l." → "monterrey"; "san pedro garza garcia" se queda). */
export function normalizarCiudad(texto: string | null | undefined): string {
  return normalizar((texto ?? "").split(",")[0])
}

/**
 * Cómo se reconoce que un lead es el negocio que ya visitamos, de más a menos
 * seguro: el código de la tarjeta (?v=), el dominio del sitio que escribió,
 * nombre del negocio + ciudad (los pide el paso 1), el dominio de su correo.
 * El nombre solo cuenta con la ciudad: hay homónimos entre ciudades.
 */
export function cruzar(lead: LeadParaCruce, visita: VisitaParaCruce): Vinculo | null {
  if (lead.visita_codigo && lead.visita_codigo.toUpperCase() === visita.codigo_corto) return "codigo"
  if (visita.host && hostDe(lead.url_sitio) === visita.host) return "dominio"
  const nombre = normalizar(lead.nombre_negocio)
  if (nombre && nombre === normalizar(visita.negocio)) {
    const ciudadLead = normalizarCiudad(lead.ciudad)
    const ciudadVisita = normalizarCiudad(visita.ciudad)
    if (ciudadLead && ciudadVisita && ciudadLead === ciudadVisita) return "nombre"
  }
  if (visita.host && dominioDeCorreo(lead.email) === visita.host) return "email"
  return null
}

const ORDEN: Record<Vinculo, number> = { codigo: 0, agente: 1, dominio: 2, nombre: 3, email: 4, manual: 5 }

async function vincular(visitaId: string, leadId: string, vinculo: Vinculo) {
  await prisma.visitaExterna.update({
    where: { id: visitaId },
    data: { lead_id: leadId, vinculo, vinculado_at: new Date() },
  })
}

/** Al crear un lead: busca entre las visitas sin dueño la que le corresponde. */
export async function vincularVisitaParaLead(leadId: string): Promise<Vinculo | null> {
  const lead = await prisma.lead.findUnique({
    where: { id: leadId },
    select: { ...SELECT_LEAD, visita: { select: { id: true } } },
  })
  if (!lead || lead.visita) return null

  const visitas = await prisma.visitaExterna.findMany({
    where: { lead_id: null },
    select: SELECT_VISITA,
  })
  const candidatas = visitas
    .map((v) => ({ v, vinculo: cruzar(lead, v) }))
    .filter((c): c is { v: VisitaParaCruce; vinculo: Vinculo } => c.vinculo !== null)
    .sort((a, b) => ORDEN[a.vinculo] - ORDEN[b.vinculo])
  const mejor = candidatas[0]
  if (!mejor) return null
  await vincular(mejor.v.id, lead.id, mejor.vinculo)
  return mejor.vinculo
}

/** Tras importar: cruza todas las visitas sin lead contra los leads sin visita. */
export async function vincularVisitasPendientes(): Promise<{ vinculadas: number }> {
  const visitas = await prisma.visitaExterna.findMany({
    where: { lead_id: null },
    select: SELECT_VISITA,
  })
  if (!visitas.length) return { vinculadas: 0 }
  const leads = await prisma.lead.findMany({
    where: { visita: null },
    orderBy: { created_at: "desc" },
    select: SELECT_LEAD,
  })
  const usados = new Set<string>()
  let vinculadas = 0
  for (const v of visitas) {
    const candidatos = leads
      .filter((l) => !usados.has(l.id))
      .map((l) => ({ l, vinculo: cruzar(l, v) }))
      .filter((c): c is { l: LeadParaCruce; vinculo: Vinculo } => c.vinculo !== null)
      .sort((a, b) => ORDEN[a.vinculo] - ORDEN[b.vinculo])
    const mejor = candidatos[0]
    if (!mejor) continue
    await vincular(v.id, mejor.l.id, mejor.vinculo)
    usados.add(mejor.l.id)
    vinculadas++
  }
  return { vinculadas }
}

export async function vincularManual(visitaId: string, leadId: string) {
  // Un lead sólo tiene una visita: si ya tenía otra, se libera.
  await prisma.visitaExterna.updateMany({
    where: { lead_id: leadId, NOT: { id: visitaId } },
    data: { lead_id: null, vinculo: null, vinculado_at: null },
  })
  await vincular(visitaId, leadId, "manual")
}

export async function desvincular(visitaId: string) {
  await prisma.visitaExterna.update({
    where: { id: visitaId },
    data: { lead_id: null, vinculo: null, vinculado_at: null },
  })
}
