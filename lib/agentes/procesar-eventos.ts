import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { CANALES, tieneConsentimiento } from "@/lib/agentes/consentimiento"
import { ETAPAS_INACTIVAS } from "@/lib/agentes/lisboa/ficha"
import { guardarSenales, vencimiento } from "@/lib/agentes/lisboa/completar"

/**
 * Convierte los hechos de negocio en trabajo: de EventoDominio a
 * TareaSeguimiento.
 *
 * Es la pieza que faltaba para que Lisboa tuviera algo que hacer. Hasta ahora
 * nadie creaba la PRIMERA tarea de un cliente —solo Lisboa creaba la
 * siguiente al cerrar una—, así que `GET /pendientes` devolvía una lista vacía
 * para siempre.
 *
 * Tres reglas que no son obvias:
 *
 * 1. Los dos hitos que arrancan el seguimiento (el diagnóstico completo y la
 *    validación publicada) comparten la llave `diagnostico:<leadId>`. Si cada
 *    uno usara la suya, el unique de TareaSeguimiento no los vería como
 *    duplicados y el mismo cliente tendría dos tareas idénticas.
 * 2. Un evento que todavía no se puede convertir en trabajo se queda
 *    PENDIENTE, no se marca procesado. Sin contacto o sin permiso no hay tarea
 *    que crear, pero puede haberla la semana que viene; marcarlo procesado lo
 *    enterraría.
 * 3. No manda nada ni cambia la etapa de nadie. Crea tareas y, cuando falta un
 *    permiso, una señal para el dueño.
 */

/** Cuántos eventos por vuelta. El cron corre a diario; no hay prisa. */
const LOTE = 200

/** A cuántos días vence la primera tarea después del diagnóstico. */
const DIAS_POST_DIAGNOSTICO = 1

export type ResumenProceso = {
  revisados: number
  tareas_creadas: number
  ya_existian: number
  senales: number
  pendientes: number
  descartados: number
}

export async function procesarEventosDeDominio(
  opciones: { lote?: number } = {},
): Promise<ResumenProceso> {
  const eventos = await prisma.eventoDominio.findMany({
    where: { procesado_at: null },
    orderBy: { created_at: "asc" },
    take: opciones.lote ?? LOTE,
    select: { id: true, tipo: true, payload: true },
  })

  const resumen: ResumenProceso = {
    revisados: eventos.length,
    tareas_creadas: 0,
    ya_existian: 0,
    senales: 0,
    pendientes: 0,
    descartados: 0,
  }

  for (const evento of eventos) {
    // Uno por transacción: un evento que falle no debe arrastrar a los demás.
    try {
      const salida = await prisma.$transaction((tx) => procesarUno(tx, evento))
      if (salida === "creada") resumen.tareas_creadas++
      if (salida === "ya_existia") resumen.ya_existian++
      if (salida === "senal") resumen.senales++
      if (salida === "pendiente") resumen.pendientes++
      if (salida === "descartado") resumen.descartados++
    } catch (error) {
      // Ni se marca procesado ni se pierde: queda con su error anotado y lo
      // reintenta la corrida del día siguiente.
      console.error(`[eventos] ${evento.tipo} ${evento.id} falló:`, error)
      await anotarIntento(evento.id, error instanceof Error ? error.message : "error desconocido")
      resumen.pendientes++
    }
  }

  return resumen
}

type Salida = "creada" | "ya_existia" | "senal" | "pendiente" | "descartado"

async function procesarUno(
  tx: Prisma.TransactionClient,
  evento: { id: string; tipo: string; payload: Prisma.JsonValue },
): Promise<Salida> {
  const leadId = (evento.payload as { lead_id?: unknown } | null)?.lead_id
  if (typeof leadId !== "string" || !leadId) {
    await marcar(tx, evento.id, "el evento no trae lead_id")
    return "descartado"
  }

  const contacto = await tx.contactoComercial.findUnique({
    where: { lead_id: leadId },
    select: { id: true, etapa: true, zona_horaria: true },
  })

  // Sin contacto no hay a quién darle seguimiento todavía. Lo habrá cuando el
  // dueño corra `agentes:backfill-contactos`, y entonces esta misma fila se
  // convierte en tarea.
  if (!contacto) {
    await anotarIntentoEn(tx, evento.id, "el lead todavía no tiene ContactoComercial")
    return "pendiente"
  }

  // Un contacto cerrado, declinado, pausado o en manos de una persona no
  // recibe seguimiento automático. Las bajas caen en `declinado`, así que esto
  // también cubre a los anonimizados.
  if (ETAPAS_INACTIVAS.includes(contacto.etapa as (typeof ETAPAS_INACTIVAS)[number])) {
    await marcar(tx, evento.id, `el contacto está en etapa "${contacto.etapa}"`)
    return "descartado"
  }

  // Sin ningún permiso vigente no se crea tarea: sería ponerle a Lisboa un
  // trabajo que sólo puede terminar en 422. Se avisa y se vuelve a intentar.
  const permitidos: string[] = []
  for (const canal of CANALES) {
    if (await tieneConsentimiento(contacto.id, canal)) permitidos.push(canal)
  }
  if (permitidos.length === 0) {
    const guardadas = await guardarSenales(
      tx,
      [
        {
          tipo: "sin_consentimiento",
          detalle:
            "Terminó el diagnóstico y no hay permiso vigente por ningún canal, así que no se creó la tarea de seguimiento.",
        },
      ],
      { contactoId: contacto.id, tareaId: null },
    )
    await anotarIntentoEn(tx, evento.id, "el contacto no tiene permiso vigente por ningún canal")
    return guardadas > 0 ? "senal" : "pendiente"
  }

  // La llave compartida por los dos hitos: el diagnóstico completo y la
  // validación publicada son el mismo arranque visto dos veces.
  const origen_evento = `diagnostico:${leadId}`
  const yaEsta = await tx.tareaSeguimiento.findFirst({
    where: { contacto_id: contacto.id, tipo: "post_diagnostico", origen_evento },
    select: { id: true },
  })
  if (yaEsta) {
    await marcar(tx, evento.id, "ya había tarea para ese arranque")
    return "ya_existia"
  }

  try {
    await tx.tareaSeguimiento.create({
      data: {
        contacto_id: contacto.id,
        tipo: "post_diagnostico",
        vence_at: vencimiento(DIAS_POST_DIAGNOSTICO, contacto.zona_horaria),
        motivo: `Terminó el diagnóstico hace ${DIAS_POST_DIAGNOSTICO} día (día ${DIAS_POST_DIAGNOSTICO} de la secuencia).`,
        creada_por: "sistema",
        origen_evento,
      },
    })
  } catch (error) {
    // Dos corridas a la vez, o el evento del diagnóstico y el de la validación
    // procesándose al mismo tiempo: el unique decide, y no es un error.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      await marcar(tx, evento.id, "otra corrida creó la tarea primero")
      return "ya_existia"
    }
    throw error
  }

  await marcar(tx, evento.id, null)
  return "creada"
}

/** Procesado: ya no se vuelve a mirar. */
async function marcar(tx: Prisma.TransactionClient, id: string, nota: string | null) {
  await tx.eventoDominio.update({
    where: { id },
    data: { procesado_at: new Date(), intentos: { increment: 1 }, error: nota },
  })
}

/** Sigue pendiente, con el porqué anotado para quien mire la tabla. */
async function anotarIntentoEn(tx: Prisma.TransactionClient, id: string, motivo: string) {
  await tx.eventoDominio.update({
    where: { id },
    data: { intentos: { increment: 1 }, error: motivo },
  })
}

async function anotarIntento(id: string, motivo: string) {
  await prisma.eventoDominio
    .update({ where: { id }, data: { intentos: { increment: 1 }, error: motivo } })
    .catch((e) => console.error("[eventos] no se pudo anotar el intento:", e))
}
