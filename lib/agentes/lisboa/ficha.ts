import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { consentimientosDe, tieneConsentimiento, CANALES, type Canal } from "@/lib/agentes/consentimiento"
import { firmante, topeSinRespuesta, tratoPorDefecto } from "@/lib/ajustes"
import { ETAPAS } from "@/lib/comercial/contracts"

/**
 * El modelo de lectura que ve Lisboa. Lo reutilizará el modo manual del PR5.
 *
 * Dos cosas gobiernan este archivo:
 *
 * 1. **Minimización.** Lisboa redacta; no envía. Así que no recibe correo ni
 *    teléfono, ni score, segmento, perfil de riesgo, presupuesto, notas
 *    internas, respuestas crudas del wizard ni el JSON del diagnóstico. Lo que
 *    sale de aquí es lo que hace falta para escribir un mensaje y nada más.
 * 2. **Nada de inventar.** Los hallazgos salen de texto que ya existe; si no
 *    hay texto apto, va vacío y se dice en `datos_faltantes`. Los precios van
 *    en null mientras no estén definidos.
 */

const MAX_HALLAZGOS = 3
const MAX_HISTORIAL = 20
const MAX_NOTA = 280
const MAX_RECHAZADOS = 5

/** Etapas en las que no hay nada que hacer con el cliente. */
export const ETAPAS_INACTIVAS = ["cerrado", "declinado", "pausado", "intervencion_humana"] as const

const truncar = (texto: string | null | undefined, largo = MAX_NOTA) =>
  texto == null ? null : texto.length > largo ? `${texto.slice(0, largo)}…` : texto

export type Ficha = Awaited<ReturnType<typeof armarFicha>>

/** `null` si el contacto no existe (la ruta lo traduce a 404). */
export async function armarFicha(contactoId: string) {
  const contacto = await prisma.contactoComercial.findUnique({
    where: { id: contactoId },
    select: {
      id: true,
      nombre: true,
      negocio: true,
      origen: true,
      origen_tipo: true,
      evento_nombre: true,
      etapa: true,
      siguiente_accion: true,
      siguiente_tipo: true,
      siguiente_fecha: true,
      nombre_contacto: true,
      trato: true,
      zona_horaria: true,
      horario_preferido: true,
      lead_id: true,
      // Nada de email ni telefono: Lisboa no los necesita y no se los damos.
    },
  })
  if (!contacto) return null

  const [consentimiento, tope, firma, tratoDefecto] = await Promise.all([
    consentimientosDe(contacto.id),
    topeSinRespuesta(),
    firmante(),
    tratoPorDefecto(),
  ])

  const [ciudad, diagnostico, plan, saliente, ultimaRespuesta, rechazados, historial] =
    await Promise.all([
      ciudadDelLead(contacto.lead_id),
      armarDiagnostico(contacto.lead_id),
      armarPlan(contacto.id),
      armarContactoSaliente(contacto.id, tope),
      armarUltimaRespuesta(contacto.id),
      armarRechazados(contacto.id),
      armarHistorial(contacto.id),
    ])

  const datosFaltantes: string[] = []
  if (firma === "[POR DEFINIR]") datosFaltantes.push("firmante")
  if (diagnostico.hallazgos.length === 0) datosFaltantes.push("hallazgos")
  if (!consentimiento.whatsapp.vigente && !consentimiento.email.vigente) {
    datosFaltantes.push("consentimiento")
  }
  // Mientras el dueño no defina qué sigue después del diagnóstico, Lisboa no
  // tiene a dónde empujar la conversación: se lo decimos en vez de que lo
  // adivine (decisión #4).
  datosFaltantes.push("siguiente_paso_post_diagnostico")

  return {
    version: 1 as const,
    cliente_id: contacto.id,
    negocio: contacto.negocio,
    activo: !ETAPAS_INACTIVAS.includes(contacto.etapa as (typeof ETAPAS_INACTIVAS)[number]),
    contacto: {
      nombre_contacto: contacto.nombre_contacto,
      trato: contacto.trato ?? tratoDefecto,
      trato_fuente: contacto.trato ? ("contacto" as const) : ("ajuste_por_defecto" as const),
      zona_horaria: contacto.zona_horaria,
      horario_preferido: contacto.horario_preferido,
      ciudad,
    },
    origen: {
      tipo: contacto.origen_tipo,
      evento_nombre: contacto.evento_nombre,
      valor_original: contacto.origen,
    },
    etapa: {
      clave: contacto.etapa,
      etiqueta: ETAPAS[contacto.etapa as keyof typeof ETAPAS] ?? contacto.etapa,
    },
    siguiente_accion: {
      texto: contacto.siguiente_accion,
      tipo: contacto.siguiente_tipo,
      fecha: contacto.siguiente_fecha,
    },
    diagnostico,
    plan,
    consentimiento,
    contacto_saliente: saliente,
    ultima_respuesta: ultimaRespuesta,
    borradores_rechazados: rechazados,
    historial,
    firmante: firma,
    datos_faltantes: datosFaltantes,
  }
}

async function ciudadDelLead(leadId: string | null) {
  if (!leadId) return null
  const lead = await prisma.lead.findUnique({ where: { id: leadId }, select: { ciudad: true } })
  return lead?.ciudad ?? null
}

/**
 * Los hallazgos, en lenguaje sencillo y SIN IA.
 *
 * Primero la validación publicada más reciente: sus componentes traen
 * `accionSugerida`, que ya está escrita para que la lea un dueño de negocio.
 * Si no hay, se cae al `diagnostico_v2` del lead, de donde sale el `summary`
 * de cada hallazgo. Si ninguno de los dos tiene texto, va vacío y la ficha lo
 * reporta: Lisboa escribe un mensaje genérico, que es mejor que uno inventado.
 */
async function armarDiagnostico(leadId: string | null) {
  const vacio = { fecha: null, hallazgos: [] as string[], visita_kioto: { hubo: false, fecha: null } }
  if (!leadId) return vacio

  const [validacion, lead, visita] = await Promise.all([
    prisma.validacion.findFirst({
      where: { lead_id: leadId, estado: "publicada" },
      orderBy: [{ publicado_at: "desc" }, { created_at: "desc" }],
      select: { resultado: true, publicado_at: true, created_at: true },
    }),
    prisma.lead.findUnique({ where: { id: leadId }, select: { diagnostico_v2: true } }),
    // VisitaExterna no tiene lead_id (solo host), así que no se cruza aquí.
    prisma.visitaAgente.findFirst({
      where: { lead_id: leadId, estado: "aprobada" },
      orderBy: { created_at: "desc" },
      select: { created_at: true, recibido_at: true },
    }),
  ])

  const visita_kioto = visita
    ? { hubo: true, fecha: visita.recibido_at ?? visita.created_at }
    : { hubo: false, fecha: null }

  const deValidacion = hallazgosDeValidacion(validacion?.resultado)
  if (deValidacion.length > 0) {
    return {
      fecha: validacion?.publicado_at ?? validacion?.created_at ?? null,
      hallazgos: deValidacion,
      visita_kioto,
    }
  }

  return {
    fecha: validacion?.publicado_at ?? validacion?.created_at ?? null,
    hallazgos: hallazgosDeDiagnostico(lead?.diagnostico_v2),
    visita_kioto,
  }
}

/**
 * El orden es la regla: filtrar → recortar con trim → deduplicar → cortar a
 * MAX_HALLAZGOS. Se deduplica ANTES de cortar porque varios componentes suelen
 * repetir la misma acción sugerida: si se cortara primero, Lisboa recibiría el
 * mismo hallazgo tres veces y los distintos nunca entrarían. Se compara el
 * texto exacto ya recortado, así que `"X"` y `" X "` son el mismo hallazgo, y
 * se conserva el orden de primera aparición.
 */
export function hallazgosDeValidacion(resultado: unknown): string[] {
  const componentes = (resultado as { componentes?: unknown })?.componentes
  if (!Array.isArray(componentes)) return []
  const acciones = componentes
    .map((c) => (c as { accionSugerida?: unknown })?.accionSugerida)
    .filter((a): a is string => typeof a === "string" && a.trim().length > 0)
    .map((a) => a.trim())
  return [...new Set(acciones)].slice(0, MAX_HALLAZGOS)
}

/** Misma regla que `hallazgosDeValidacion`, sobre los findings del diagnóstico. */
export function hallazgosDeDiagnostico(diagnostico: unknown): string[] {
  const findings = (diagnostico as { findings?: unknown })?.findings
  if (!Array.isArray(findings)) return []
  const resumenes = findings
    .map((f) => (f as { summary?: unknown })?.summary)
    .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
    .map((s) => s.trim())
  return [...new Set(resumenes)].slice(0, MAX_HALLAZGOS)
}

/** El plan con sus módulos. El precio va en null mientras no esté definido. */
async function armarPlan(contactoId: string) {
  const plan = await prisma.plan.findUnique({
    where: { contacto_id: contactoId },
    select: {
      estado: true,
      modulos: {
        select: {
          estado: true,
          precio_acordado_centavos: true,
          modulo: { select: { clave: true, nombre: true, precio_centavos: true } },
        },
      },
    },
  })
  if (!plan) return null

  return {
    estado: plan.estado,
    modulos: plan.modulos.map((pm) => ({
      clave: pm.modulo.clave,
      nombre: pm.modulo.nombre,
      estado: pm.estado,
      // Nunca se inventa un precio: si no está definido, va null y Lisboa no
      // lo menciona.
      precio: pm.precio_acordado_centavos ?? pm.modulo.precio_centavos ?? null,
    })),
  }
}

/**
 * Cuántos mensajes se mandaron sin que el cliente conteste.
 *
 * Se cuentan los borradores `enviado` posteriores a la última respuesta
 * registrada. OJO: el evento de respuesta todavía no guarda canal, así que una
 * respuesta reinicia el conteo de LOS DOS canales. El PR5 agregará el canal y
 * entonces esto se podrá separar.
 *
 * Vive aquí una sola vez y la usan los dos lados: la ficha, para que Lisboa vea
 * cuánto le queda, y POST /borradores, para frenarla al llegar al tope. Si cada
 * uno tuviera su copia, la ficha podría decir «2 de 3» y el servidor contestar
 * `tope_alcanzado` en la misma petición.
 */
export async function contarSinRespuesta(
  cliente: ClienteDeLectura,
  contactoId: string,
  canal: Canal,
): Promise<number> {
  const respuesta = await cliente.eventoComercial.findFirst({
    where: { contacto_id: contactoId, tipo: "respuesta" },
    orderBy: { created_at: "desc" },
    select: { created_at: true },
  })

  return cliente.borrador.count({
    where: {
      contacto_id: contactoId,
      canal,
      estado: "enviado",
      ...(respuesta ? { enviado_at: { gt: respuesta.created_at } } : {}),
    },
  })
}

/** Lo mínimo que necesita `contarSinRespuesta`: sirve `prisma` y un `tx`. */
type ClienteDeLectura = Pick<Prisma.TransactionClient, "eventoComercial" | "borrador">

async function armarContactoSaliente(contactoId: string, tope: number) {
  const sin_respuesta = {} as Record<Canal, number>
  for (const canal of CANALES) {
    sin_respuesta[canal] = await contarSinRespuesta(prisma, contactoId, canal)
  }

  const ultimo = await prisma.borrador.findFirst({
    where: { contacto_id: contactoId, estado: "enviado" },
    orderBy: { enviado_at: "desc" },
    select: { enviado_at: true },
  })

  return { sin_respuesta, tope, ultimo_envio_at: ultimo?.enviado_at ?? null }
}

async function armarUltimaRespuesta(contactoId: string) {
  const evento = await prisma.eventoComercial.findFirst({
    where: { contacto_id: contactoId, tipo: "respuesta" },
    orderBy: { created_at: "desc" },
    select: { created_at: true, nota: true },
  })
  return {
    at: evento?.created_at ?? null,
    // El evento no guarda canal ni tono todavía (PR5).
    canal: null,
    resumen: truncar(evento?.nota),
    tono: null,
  }
}

/** Para qué le sirve: la nota del rechazo dice qué corregir. */
async function armarRechazados(contactoId: string) {
  const borradores = await prisma.borrador.findMany({
    where: { contacto_id: contactoId, estado: "rechazado" },
    orderBy: { updated_at: "desc" },
    take: MAX_RECHAZADOS,
    select: { updated_at: true, nota_rechazo: true },
  })
  return borradores.map((b) => ({ at: b.updated_at, nota_rechazo: b.nota_rechazo }))
}

/**
 * Los últimos 20 eventos.
 *
 * OJO: `nota` es texto libre que escribe el admin en el panel, así que puede
 * traer datos personales que la minimización no alcanza a filtrar (un teléfono
 * escrito a mano, por ejemplo). Va truncada a 280 caracteres. Si se decide no
 * mandarla, es quitar una línea de aquí (decisión #12).
 */
async function armarHistorial(contactoId: string) {
  const eventos = await prisma.eventoComercial.findMany({
    where: { contacto_id: contactoId },
    orderBy: { created_at: "desc" },
    take: MAX_HISTORIAL,
    select: { created_at: true, tipo: true, autor_tipo: true, nota: true },
  })
  return eventos.map((e) => ({
    at: e.created_at,
    tipo: e.tipo,
    autor: e.autor_tipo,
    nota: truncar(e.nota),
  }))
}

// ── Pendientes ─────────────────────────────────────────────────────────────

export type TareaPendiente = {
  tarea_id: string
  cliente_id: string
  tipo: string
  vence_at: Date
  motivo: string
  negocio: string
  canales_permitidos: Canal[]
}

/**
 * Las tareas que le toca atender hoy.
 *
 * Se excluyen los contactos en etapa inactiva, y eso cubre solo a los
 * anonimizados: una baja los deja en `declinado`. No hace falta una regla
 * aparte para ellos.
 */
export async function tareasPendientes({
  hasta,
  limite,
}: {
  hasta: Date
  limite: number
}): Promise<TareaPendiente[]> {
  const tareas = await prisma.tareaSeguimiento.findMany({
    where: {
      estado: "pendiente",
      vence_at: { lte: hasta },
      contacto: { etapa: { notIn: [...ETAPAS_INACTIVAS] } },
    },
    orderBy: { vence_at: "asc" },
    take: limite,
    select: {
      id: true,
      tipo: true,
      vence_at: true,
      motivo: true,
      contacto: { select: { id: true, negocio: true } },
    },
  })

  return Promise.all(
    tareas.map(async (t) => ({
      tarea_id: t.id,
      cliente_id: t.contacto.id,
      tipo: t.tipo,
      vence_at: t.vence_at,
      motivo: t.motivo,
      negocio: t.contacto.negocio,
      canales_permitidos: await canalesPermitidos(t.contacto.id),
    })),
  )
}

async function canalesPermitidos(contactoId: string): Promise<Canal[]> {
  const permitidos: Canal[] = []
  for (const canal of CANALES) {
    if (await tieneConsentimiento(contactoId, canal)) permitidos.push(canal)
  }
  return permitidos
}

/**
 * El fin del día en la Ciudad de México, que es la zona del negocio. Si Lisboa
 * no manda `hasta`, lo que quiere es «lo de hoy», y «hoy» aquí no es UTC.
 */
export function finDelDiaEnMexico(ahora = new Date()): Date {
  const enMexico = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(ahora)
  // Medianoche del día siguiente, menos un milisegundo.
  const siguiente = new Date(`${enMexico}T00:00:00-06:00`)
  siguiente.setDate(siguiente.getDate() + 1)
  return new Date(siguiente.getTime() - 1)
}
