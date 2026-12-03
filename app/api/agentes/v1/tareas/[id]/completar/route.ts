import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { conIdempotencia, type RespuestaDeAgente } from "@/lib/agentes/core/idempotencia"
import { ErrorDeAgente, respuestaOk, rutaAgente } from "@/lib/agentes/core/respuesta"
import { completarTarea, TareaNoAplicable } from "@/lib/agentes/lisboa/completar"
import { CompletarTareaSchema, primerError } from "@/lib/agentes/lisboa/contrato"
import { lisboaActiva } from "@/lib/ajustes"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// POST /api/agentes/v1/tareas/{id}/completar — cerrar una tarea sin proponer
// mensaje: «ya respondió», «no hay nada que hacer», «que lo vea una persona».
//
// Es el camino corto del bloque de /borradores, y comparte con él
// `completarTarea` para que las dos no se separen con el tiempo.
export const POST = rutaAgente(
  { agente: "lisboa", permiso: "tareas:write", accion: "lisboa.completar" },
  async ({ request }) => {
    if (!(await lisboaActiva())) {
      throw new ErrorDeAgente("lisboa_apagada", "El seguimiento de Lisboa está apagado")
    }

    const tareaId = idDeLaRuta(request)
    const cuerpo = await request.json().catch(() => null)
    const parsed = CompletarTareaSchema.safeParse(cuerpo)
    if (!parsed.success) throw new ErrorDeAgente("validacion", primerError(parsed.error))
    const entrada = parsed.data

    const deCabecera = request.headers.get("Idempotency-Key")
    if (deCabecera && deCabecera !== entrada.request_id) {
      throw new ErrorDeAgente(
        "validacion",
        "El header Idempotency-Key y el request_id del cuerpo no coinciden",
      )
    }

    // `borrador_listo` no cabe aquí: ese resultado significa que hay un mensaje
    // propuesto, y por este camino no se crea ninguno. Si se aceptara, la tarea
    // quedaría cerrada «con borrador» y sin borrador.
    if (entrada.resultado === "borrador_listo") {
      throw new ErrorDeAgente(
        "validacion",
        'El resultado "borrador_listo" va por POST /borradores, que es el que crea el mensaje',
        { codigo: "resultado_no_aplicable" },
      )
    }

    const resultado = await conIdempotencia(
      {
        request_id: entrada.request_id,
        agente: "lisboa",
        accion: "lisboa.completar",
        input: { tarea_id: tareaId, ...(cuerpo as Record<string, unknown>) },
      },
      () => aplicar(tareaId, entrada),
    )

    return respuestaOk(resultado.cuerpo as Record<string, unknown>, resultado.status)
  },
)

async function aplicar(
  tareaId: string,
  entrada: ReturnType<typeof CompletarTareaSchema.parse>,
): Promise<RespuestaDeAgente> {
  const marca = `lisboa:completar:${entrada.request_id}`

  const cuerpo = await prisma
    .$transaction(
      async (tx) => {
        const yaEsta = await tx.eventoComercial.findUnique({
          where: { request_id: marca },
          select: { estado: true },
        })
        if (yaEsta) return (yaEsta.estado as Record<string, unknown>).respuesta ?? null

        const cierre = await completarTarea(tx, {
          tareaId,
          resultado: entrada.resultado,
          siguiente_tarea: entrada.siguiente_tarea,
          senales: entrada.senales ? [...entrada.senales] : [],
        })

        const tarea = await tx.tareaSeguimiento.findUniqueOrThrow({
          where: { id: tareaId },
          select: { contacto_id: true },
        })

        const respuesta = {
          tarea_id: cierre.tarea_id,
          tarea_estado: cierre.estado,
          senales_guardadas: cierre.senales_guardadas,
          siguiente_tarea_id: cierre.siguiente_tarea_id,
          siguiente_tarea_propuesta: cierre.siguiente_tarea_propuesta,
        }

        await tx.eventoComercial.create({
          data: {
            contacto_id: tarea.contacto_id,
            request_id: marca,
            tipo: "tarea_completada",
            autor_tipo: "agente",
            autor_id: "lisboa",
            nota: `Lisboa cerró la tarea con resultado "${entrada.resultado}".`,
            estado: JSON.parse(
              JSON.stringify({ tarea_id: tareaId, resultado: entrada.resultado, respuesta }),
            ),
          },
        })

        return respuesta
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    )
    .catch((error: unknown) => {
      if (error instanceof TareaNoAplicable) throw new ErrorDeAgente(error.codigo, error.message)
      throw error
    })

  return { status: 200, cuerpo }
}

/** .../tareas/<id>/completar */
function idDeLaRuta(request: Request) {
  const partes = new URL(request.url).pathname.split("/").filter(Boolean)
  const i = partes.indexOf("tareas")
  const id = i !== -1 ? partes[i + 1] : undefined
  if (!id) throw new ErrorDeAgente("validacion", "Falta el id de la tarea en la ruta")
  return decodeURIComponent(id)
}
