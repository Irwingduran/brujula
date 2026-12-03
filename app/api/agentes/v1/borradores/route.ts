import { NextResponse } from "next/server"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { tieneConsentimiento } from "@/lib/agentes/consentimiento"
import { conIdempotencia, type RespuestaDeAgente } from "@/lib/agentes/core/idempotencia"
import {
  cuerpoDeError,
  ErrorDeAgente,
  respuestaOk,
  rutaAgente,
} from "@/lib/agentes/core/respuesta"
import { ESTADOS_BORRADOR_VIVOS } from "@/lib/agentes/estados"
import { completarTarea, guardarSenales, TareaNoAplicable } from "@/lib/agentes/lisboa/completar"
import {
  BloqueLisboaSchema,
  detalleDeError,
  primerError,
  type BloqueLisboa,
} from "@/lib/agentes/lisboa/contrato"
import { lisboaActiva, topeSinRespuesta } from "@/lib/ajustes"
import { normalizarTelefonoMx } from "@/lib/whatsapp-enlace"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// POST /api/agentes/v1/borradores — el bloque completo que Lisboa entrega por
// tarea: el borrador (o null), sus señales y el cierre de la tarea.
//
// NADA SE ENVÍA AQUÍ. Lo único que pasa es que queda un Borrador en
// `pendiente` esperando que el dueño lo apruebe y lo mande a mano.
export const POST = rutaAgente(
  { agente: "lisboa", permiso: "borradores:write", accion: "lisboa.bloque" },
  async ({ request, agente }) => {
    if (!(await lisboaActiva())) {
      throw new ErrorDeAgente("lisboa_apagada", "El seguimiento de Lisboa está apagado")
    }

    // El bloque siempre cierra la tarea, así que hace falta el otro scope
    // también. Mejor decirlo aquí que a medio camino.
    if (!agente.permisos.includes("tareas:write")) {
      throw new ErrorDeAgente(
        "sin_permiso",
        "El bloque completa la tarea: la credencial también necesita tareas:write",
        { codigo: "falta_tareas_write" },
      )
    }

    const cuerpo = await request.json().catch(() => null)
    const parsed = BloqueLisboaSchema.safeParse(cuerpo)
    if (!parsed.success) {
      // Ojo: el filtro de contenido vive en el Zod, así que un texto con precio
      // o enlace sale aquí —antes de buscar la tarea— y no al final de la
      // secuencia de revisiones. A propósito: así no se toca la base por un
      // texto que de todos modos no se podría usar.
      throw new ErrorDeAgente("validacion", primerError(parsed.error), detalleDeError(parsed.error))
    }
    const bloque = parsed.data

    const deCabecera = request.headers.get("Idempotency-Key")
    if (deCabecera && deCabecera !== bloque.request_id) {
      throw new ErrorDeAgente(
        "validacion",
        "El header Idempotency-Key y el request_id del cuerpo no coinciden",
      )
    }

    const resultado = await conIdempotencia(
      { request_id: bloque.request_id, agente: "lisboa", accion: "lisboa.bloque", input: cuerpo },
      () => aplicarBloque(bloque),
    )

    // Los 422 con señal salen como respuesta y no como excepción (ver
    // `responderRechazo`), así que aquí hay que distinguirlos.
    if (resultado.status >= 400) {
      return NextResponse.json(resultado.cuerpo, { status: resultado.status })
    }
    return respuestaOk(resultado.cuerpo as Record<string, unknown>, resultado.status)
  },
)

/** Lo que falló de forma que deja señal: sale como 422, no como excepción. */
type Rechazo = {
  codigo: "sin_consentimiento" | "tope_alcanzado"
  mensaje: string
  senal: "sin_consentimiento" | "en_riesgo"
  contactoId: string
}

async function aplicarBloque(bloque: BloqueLisboa): Promise<RespuestaDeAgente> {
  const marca = `lisboa:bloque:${bloque.request_id}`
  let rechazo: Rechazo | null = null

  const cuerpo = await prisma
    .$transaction(
      async (tx) => {
        // Guarda propia, dentro de la transacción que escribe: la idempotencia
        // del núcleo protege el reintento secuencial, pero la escritura real
        // necesita su propio candado (ver lib/agentes/core/idempotencia.ts).
        const yaEsta = await tx.eventoComercial.findUnique({
          where: { request_id: marca },
          select: { estado: true },
        })
        if (yaEsta) return (yaEsta.estado as Record<string, unknown>).respuesta ?? null

        const tarea = await tx.tareaSeguimiento.findUnique({
          where: { id: bloque.tarea_id },
          select: { id: true, contacto_id: true, estado: true },
        })
        if (!tarea || tarea.contacto_id !== bloque.cliente_id) {
          throw new ErrorDeAgente("no_encontrado", "Esa tarea no existe")
        }
        if (!["pendiente", "en_proceso"].includes(tarea.estado)) {
          throw new ErrorDeAgente("conflicto", `La tarea ya está en "${tarea.estado}"`)
        }

        let borradorId: string | null = null

        if (bloque.borrador) {
          const canal = bloque.borrador.canal
          const contacto = await tx.contactoComercial.findUniqueOrThrow({
            where: { id: tarea.contacto_id },
            select: { email: true, telefono: true },
          })

          // 1) Permiso. Sin esto no hay borrador, y punto.
          if (!(await tieneConsentimiento(tarea.contacto_id, canal))) {
            rechazo = {
              codigo: "sin_consentimiento",
              mensaje: `No hay permiso vigente para ${canal}`,
              senal: "sin_consentimiento",
              contactoId: tarea.contacto_id,
            }
            return null
          }

          // 2) Tope: el freno que evita perseguir a quien no contesta.
          const tope = await topeSinRespuesta()
          const sinRespuesta = await contarSinRespuesta(tx, tarea.contacto_id, canal)
          if (sinRespuesta >= tope) {
            rechazo = {
              codigo: "tope_alcanzado",
              mensaje: `Ya hay ${sinRespuesta} mensajes sin respuesta por ${canal} (tope ${tope})`,
              senal: "en_riesgo",
              contactoId: tarea.contacto_id,
            }
            return null
          }

          // 3) Un borrador vivo por tarea y canal.
          const vivo = await tx.borrador.findFirst({
            where: { tarea_id: tarea.id, canal, estado: { in: [...ESTADOS_BORRADOR_VIVOS] } },
            select: { id: true },
          })
          if (vivo) {
            throw new ErrorDeAgente(
              "conflicto",
              "Ya hay un borrador vivo para esa tarea y canal",
              { codigo: "borrador_duplicado" },
            )
          }

          // 4) Con qué se mandaría. El dato NO se le devuelve a Lisboa.
          if (canal === "email" && !contacto.email) {
            throw new ErrorDeAgente(
              "validacion",
              "El contacto no tiene correo para ese canal",
              { codigo: "sin_dato_de_envio" },
            )
          }
          if (canal === "whatsapp" && !normalizarTelefonoMx(contacto.telefono ?? "")) {
            throw new ErrorDeAgente(
              "validacion",
              "El contacto no tiene un teléfono utilizable",
              { codigo: "sin_dato_de_envio" },
            )
          }

          const creado = await tx.borrador.create({
            data: {
              tarea_id: tarea.id,
              contacto_id: tarea.contacto_id,
              canal,
              asunto: bloque.borrador.asunto ?? null,
              texto: bloque.borrador.texto,
              variante_b: bloque.borrador.variante_b ?? null,
              motivo: bloque.borrador.motivo,
              estado: "pendiente",
              autor_agente: "lisboa",
              request_id: bloque.request_id,
            },
            select: { id: true },
          })
          borradorId = creado.id
        }

        const cierre = await completarTarea(tx, {
          tareaId: tarea.id,
          clienteId: bloque.cliente_id,
          resultado: bloque.completar.resultado,
          siguiente_tarea: bloque.completar.siguiente_tarea,
          senales: bloque.senales ? [...bloque.senales] : [],
          borradorId,
        })

        const respuesta = {
          borrador_id: borradorId,
          estado: borradorId ? "pendiente" : null,
          tarea_estado: cierre.estado,
          senales_guardadas: cierre.senales_guardadas,
          siguiente_tarea_id: cierre.siguiente_tarea_id,
          siguiente_tarea_propuesta: cierre.siguiente_tarea_propuesta,
        }

        await tx.eventoComercial.create({
          data: {
            contacto_id: tarea.contacto_id,
            request_id: marca,
            tipo: borradorId ? "borrador_propuesto" : "tarea_completada",
            autor_tipo: "agente",
            autor_id: "lisboa",
            // Sin el texto del borrador: el historial lo lee gente y no hace
            // falta duplicar el mensaje aquí.
            nota: borradorId
              ? `Lisboa propuso un mensaje por ${bloque.borrador?.canal}.`
              : `Lisboa cerró la tarea con resultado "${bloque.completar.resultado}".`,
            estado: JSON.parse(
              JSON.stringify({
                tarea_id: tarea.id,
                borrador_id: borradorId,
                resultado: bloque.completar.resultado,
                senales: cierre.senales_guardadas,
                respuesta,
              }),
            ),
          },
        })

        return respuesta
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    )
    .catch(traducirConflicto)

  // La señal se crea FUERA de la transacción: si se creara dentro, el 422
  // revertiría justamente el aviso que el dueño necesita ver.
  if (rechazo) return await responderRechazo(rechazo, bloque)

  return { status: 201, cuerpo }
}

/** Un 422 que sí deja constancia, y que se puede reintentar. */
async function responderRechazo(rechazo: Rechazo, bloque: BloqueLisboa): Promise<RespuestaDeAgente> {
  await prisma.$transaction((tx) =>
    guardarSenales(
      tx,
      [{ tipo: rechazo.senal, detalle: rechazo.mensaje }],
      { contactoId: rechazo.contactoId, tareaId: bloque.tarea_id },
    ),
  )

  // Se devuelve como respuesta, no como excepción: conIdempotencia libera la
  // reserva en los 4xx, así que Lisboa puede reintentar con el mismo
  // request_id cuando el dueño registre el permiso.
  return {
    status: 422,
    cuerpo: cuerpoDeError("validacion", rechazo.mensaje, { codigo: rechazo.codigo }),
  }
}

async function contarSinRespuesta(
  tx: Prisma.TransactionClient,
  contactoId: string,
  canal: string,
) {
  const respuesta = await tx.eventoComercial.findFirst({
    where: { contacto_id: contactoId, tipo: "respuesta" },
    orderBy: { created_at: "desc" },
    select: { created_at: true },
  })
  return tx.borrador.count({
    where: {
      contacto_id: contactoId,
      canal,
      estado: "enviado",
      ...(respuesta ? { enviado_at: { gt: respuesta.created_at } } : {}),
    },
  })
}

/** TareaNoAplicable y los choques de unicidad, al código que les toca. */
function traducirConflicto(error: unknown): never {
  if (error instanceof TareaNoAplicable) {
    throw new ErrorDeAgente(error.codigo, error.message)
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    throw new ErrorDeAgente(
      "conflicto",
      "Ya hay un borrador con ese request_id",
      { codigo: "borrador_duplicado" },
    )
  }
  throw error
}
