import { prisma } from "@/lib/prisma"
import { hostDe } from "@/lib/visitas/csv"

export type Vinculo = "codigo" | "dominio" | "email" | "manual"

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
}

interface VisitaParaCruce {
  id: string
  codigo_corto: string
  host: string | null
}

/**
 * Cómo se reconoce que un lead es el negocio que ya visitamos, de más a menos
 * seguro: el código de la tarjeta (?v=), el dominio del sitio que escribió,
 * el dominio de su correo. Nombre del negocio no se pide en el wizard, así
 * que lo que no cae aquí se vincula a mano desde /admin/visitas.
 */
export function cruzar(lead: LeadParaCruce, visita: VisitaParaCruce): Vinculo | null {
  if (lead.visita_codigo && lead.visita_codigo.toUpperCase() === visita.codigo_corto) return "codigo"
  if (!visita.host) return null
  if (hostDe(lead.url_sitio) === visita.host) return "dominio"
  if (dominioDeCorreo(lead.email) === visita.host) return "email"
  return null
}

const ORDEN: Record<Vinculo, number> = { codigo: 0, dominio: 1, email: 2, manual: 3 }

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
    select: { id: true, email: true, url_sitio: true, visita_codigo: true, visita: { select: { id: true } } },
  })
  if (!lead || lead.visita) return null

  const visitas = await prisma.visitaExterna.findMany({
    where: { lead_id: null },
    select: { id: true, codigo_corto: true, host: true },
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
    select: { id: true, codigo_corto: true, host: true },
  })
  if (!visitas.length) return { vinculadas: 0 }
  const leads = await prisma.lead.findMany({
    where: { visita: null },
    orderBy: { created_at: "desc" },
    select: { id: true, email: true, url_sitio: true, visita_codigo: true },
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
