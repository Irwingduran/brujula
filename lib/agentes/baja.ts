import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { CANALES, FINALIDADES, revocarConsentimiento } from "./consentimiento"

/**
 * Atender una solicitud de baja: se anonimiza, no se borra.
 *
 * Por qué no borrar: Consentimiento, TareaSeguimiento, Borrador, Plan y
 * EventoComercial apuntan a ContactoComercial con `onDelete: Restrict`, así
 * que un contacto con historial no se puede borrar. Pero sobre todo, borrar la
 * constancia de consentimiento y de baja destruiría justamente la prueba de
 * que la solicitud se respetó. Así que se conserva la fila y se neutraliza
 * todo dato personal.
 *
 * NO se conecta a ningún endpoint, botón ni cron en este PR: se invoca a mano
 * con `pnpm agentes:anonimizar-contacto`. El panel es PR5.
 *
 * Es idempotente: la marca es el EventoComercial `baja:<contactoId>`, cuyo
 * request_id es único, así que dos corridas simultáneas no duplican nada.
 *
 * OJO: una anonimización aplicada NO se puede deshacer. Es su propósito.
 *
 * Lo que este camino NO toca, porque lo decide el dueño (ver el PR):
 * los datos personales del Lead ligado, la WizardSession (que se purga sola
 * por `purge_at`), y los eventos anteriores del historial salvo que se pida
 * `neutralizarEventos`.
 */

export const MARCA = "[ELIMINADO]"

export type ResumenBaja = {
  yaAnonimizado: boolean
  contacto: number
  consentimientosRevocados: number
  consentimientosDelLeadRevocados: number
  borradores: number
  tareas: number
  senales: number
  eventosNeutralizados: number
}

export type OpcionesBaja = {
  /** Rótulo o folio del dueño. Nunca un dato del cliente. */
  solicitadoPor: string
  /** Los eventos anteriores guardan una copia de los datos personales. */
  neutralizarEventos?: boolean
}

const VACIO: ResumenBaja = {
  yaAnonimizado: false,
  contacto: 0,
  consentimientosRevocados: 0,
  consentimientosDelLeadRevocados: 0,
  borradores: 0,
  tareas: 0,
  senales: 0,
  eventosNeutralizados: 0,
}

/** Lo que haría, sin escribir nada. */
export async function ensayoDeBaja(
  contactoId: string,
  { neutralizarEventos = false } = {},
): Promise<ResumenBaja> {
  const contacto = await prisma.contactoComercial.findUnique({
    where: { id: contactoId },
    select: { id: true, lead_id: true },
  })
  if (!contacto) throw new Error(`No existe el contacto ${contactoId}`)

  const constancia = await prisma.eventoComercial.findUnique({
    where: { request_id: `baja:${contactoId}` },
  })
  if (constancia) {
    // Ya anonimizado. Si se pide neutralizar el historial y la primera corrida
    // no lo hizo, todavía queda algo que hacer: contarlo.
    const seNeutralizaron =
      (constancia.estado as { eventos_neutralizados?: boolean } | null)?.eventos_neutralizados === true
    const faltaElHistorial =
      neutralizarEventos &&
      !seNeutralizaron &&
      !(await prisma.eventoComercial.findUnique({ where: { request_id: `baja-eventos:${contactoId}` } }))
    return {
      ...VACIO,
      yaAnonimizado: true,
      eventosNeutralizados: faltaElHistorial
        ? await prisma.eventoComercial.count({
            where: { contacto_id: contactoId, request_id: { not: `baja:${contactoId}` } },
          })
        : 0,
    }
  }

  const [consentimientos, delLead, borradores, tareas, senales, eventos] = await Promise.all([
    prisma.consentimiento.count({ where: { contacto_id: contactoId, revocado_at: null } }),
    contacto.lead_id
      ? prisma.consentimiento.count({
          where: { lead_id: contacto.lead_id, contacto_id: null, revocado_at: null },
        })
      : Promise.resolve(0),
    prisma.borrador.count({ where: { contacto_id: contactoId } }),
    prisma.tareaSeguimiento.count({ where: { contacto_id: contactoId } }),
    prisma.senalAgente.count({ where: { contacto_id: contactoId } }),
    prisma.eventoComercial.count({ where: { contacto_id: contactoId } }),
  ])

  return {
    yaAnonimizado: false,
    contacto: 1,
    consentimientosRevocados: consentimientos,
    consentimientosDelLeadRevocados: delLead,
    borradores,
    tareas,
    senales,
    eventosNeutralizados: eventos,
  }
}

export async function anonimizarContacto(
  contactoId: string,
  opciones: OpcionesBaja,
): Promise<ResumenBaja> {
  if (!opciones.solicitadoPor?.trim()) {
    throw new Error("Falta quién solicitó la baja (un rótulo o folio, nunca un dato del cliente)")
  }

  return prisma.$transaction(
    async (tx) => {
      const contacto = await tx.contactoComercial.findUnique({ where: { id: contactoId } })
      if (!contacto) throw new Error(`No existe el contacto ${contactoId}`)

      const marcaDeBaja = `baja:${contactoId}`
      const yaEsta = await tx.eventoComercial.findUnique({ where: { request_id: marcaDeBaja } })
      if (yaEsta) {
        // Ya estaba anonimizado, pero el historial puede seguir con los datos:
        // la primera vez se corrió sin neutralizarEventos y ahora sí se pide.
        // Es un segundo paso, no una baja nueva.
        const seNeutralizaron =
          (yaEsta.estado as { eventos_neutralizados?: boolean } | null)?.eventos_neutralizados === true
        if (opciones.neutralizarEventos && !seNeutralizaron) {
          return {
            ...VACIO,
            yaAnonimizado: true,
            eventosNeutralizados: await neutralizarHistorial(tx, contactoId, marcaDeBaja, opciones.solicitadoPor),
          }
        }
        return { ...VACIO, yaAnonimizado: true }
      }

      // 1) El contacto. `etapa` pasa a "declinado" porque es el cierre que ya
      //    existe, y un cierre no puede tener siguiente acción pendiente.
      await tx.contactoComercial.update({
        where: { id: contactoId },
        data: {
          nombre: MARCA,
          negocio: MARCA,
          email: null,
          telefono: null,
          nombre_contacto: null,
          horario_preferido: null,
          siguiente_accion: null,
          siguiente_tipo: null,
          siguiente_fecha: null,
          llamada_confirmada_at: null,
          canal: "sin_canal",
          etapa: "declinado",
          version: { increment: 1 },
        },
      })

      // 2) Los permisos: se revocan, no se borran. La constancia de que hubo
      //    permiso y de que se retiró es justo lo que prueba que se respetó
      //    la solicitud.
      let consentimientosRevocados = 0
      for (const canal of CANALES) {
        for (const finalidad of FINALIDADES) {
          consentimientosRevocados += await revocarConsentimiento(
            contactoId,
            canal,
            "baja_admin",
            finalidad,
            tx,
          )
        }
      }

      // Y los que quedaron solo con lead_id: si no, una adopción posterior
      // (C1) los volvería a ligar con permiso vigente.
      let consentimientosDelLeadRevocados = 0
      if (contacto.lead_id) {
        const { count } = await tx.consentimiento.updateMany({
          where: { lead_id: contacto.lead_id, contacto_id: null, revocado_at: null },
          data: { revocado_at: new Date() },
        })
        consentimientosDelLeadRevocados = count
      }

      // 3) Borradores: el texto se neutraliza siempre; los que todavía se
      //    podían aprobar se descartan. Los enviados conservan su estado,
      //    porque son historia de algo que sí ocurrió.
      const borradores = await tx.borrador.findMany({
        where: { contacto_id: contactoId },
        select: { id: true, estado: true },
      })
      for (const b of borradores) {
        await tx.borrador.update({
          where: { id: b.id },
          data: {
            texto: MARCA,
            motivo: MARCA,
            asunto: null,
            variante_b: null,
            texto_final: null,
            nota_rechazo: null,
            ...(["pendiente", "aprobado", "editado"].includes(b.estado)
              ? { estado: "descartado" }
              : {}),
          },
        })
      }

      // 4) Tareas: el motivo es texto libre; las abiertas se cancelan.
      const { count: tareas } = await tx.tareaSeguimiento.updateMany({
        where: { contacto_id: contactoId },
        data: { motivo: MARCA },
      })
      await tx.tareaSeguimiento.updateMany({
        where: { contacto_id: contactoId, estado: { in: ["pendiente", "en_proceso"] } },
        data: { estado: "cancelada" },
      })

      // 5) Señales. No tienen llave foránea: se buscan por contacto_id.
      const { count: senales } = await tx.senalAgente.updateMany({
        where: { contacto_id: contactoId },
        data: { detalle: MARCA },
      })
      await tx.senalAgente.updateMany({
        where: { contacto_id: contactoId, atendida_at: null },
        data: { atendida_at: new Date(), atendida_por: "sistema:baja" },
      })

      // 6) El historial. Su `estado` guarda una copia de los datos del
      //    contacto (nombre, negocio, email, teléfono) y `nota` es texto
      //    libre del admin, así que anonimizar solo la fila del contacto
      //    dejaría los datos aquí. Se neutraliza solo si se pide: la decisión
      //    es del dueño, porque el historial es un apéndice inmutable por
      //    convención.
      let eventosNeutralizados = 0
      if (opciones.neutralizarEventos) {
        const { count } = await tx.eventoComercial.updateMany({
          where: { contacto_id: contactoId },
          data: { nota: MARCA, estado: { anonimizado: true } },
        })
        eventosNeutralizados = count
      }

      // 7) La constancia de la baja. Su request_id es la marca de
      //    idempotencia: único, así que dos corridas no la duplican.
      await tx.eventoComercial.create({
        data: {
          contacto_id: contactoId,
          request_id: marcaDeBaja,
          tipo: "baja",
          autor_tipo: "sistema",
          nota: `Se atendió una solicitud de baja. Solicitada por: ${opciones.solicitadoPor.trim()}. Se eliminaron los datos personales y se revocaron los permisos de contacto.`,
          estado: {
            solicitado_por: opciones.solicitadoPor.trim(),
            eventos_neutralizados: opciones.neutralizarEventos === true,
          },
        },
      })

      return {
        yaAnonimizado: false,
        contacto: 1,
        consentimientosRevocados,
        consentimientosDelLeadRevocados,
        borradores: borradores.length,
        tareas,
        senales,
        eventosNeutralizados,
      }
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  )
}

/** Lo que usa el cliente de la transacción para neutralizar el historial. */
type ClienteEventos = Pick<Prisma.TransactionClient, "eventoComercial">

/**
 * Neutraliza los eventos anteriores de un contacto ya anonimizado, sin tocar
 * la constancia de la baja (que no lleva datos personales y es la prueba de
 * que la solicitud se atendió).
 *
 * Deja su propia constancia con `baja-eventos:<id>`, que además es la marca de
 * idempotencia: correrlo dos veces no hace nada la segunda.
 */
async function neutralizarHistorial(
  tx: ClienteEventos,
  contactoId: string,
  marcaDeBaja: string,
  solicitadoPor: string,
) {
  const marca = `baja-eventos:${contactoId}`
  if (await tx.eventoComercial.findUnique({ where: { request_id: marca } })) return 0

  const { count } = await tx.eventoComercial.updateMany({
    where: { contacto_id: contactoId, request_id: { notIn: [marcaDeBaja, marca] } },
    data: { nota: MARCA, estado: { anonimizado: true } },
  })

  await tx.eventoComercial.create({
    data: {
      contacto_id: contactoId,
      request_id: marca,
      tipo: "baja",
      autor_tipo: "sistema",
      nota: `Se neutralizó el historial anterior de un contacto ya dado de baja. Solicitada por: ${solicitadoPor.trim()}.`,
      estado: { solicitado_por: solicitadoPor.trim(), eventos_neutralizados: true },
    },
  })

  return count
}
