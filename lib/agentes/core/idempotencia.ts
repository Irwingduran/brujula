import { createHash } from "node:crypto"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import type { Agente } from "./permisos"

// Idempotencia de las escrituras de agentes. Misma idea que el `input_hash` de
// lib/comercial/store.ts, pero guardada aparte para que sirva a cualquier
// acción y no solo a los contactos.
//
// Un agente reintenta por su cuenta cuando se le cae la red o se le vence un
// tiempo de espera. Sin esto, el reintento crea un segundo borrador y el dueño
// ve dos mensajes propuestos para el mismo cliente.

export type RespuestaDeAgente = { status: number; cuerpo: unknown }

export class ConflictoDeIdempotencia extends Error {
  readonly codigo = "conflicto"
  constructor(mensaje = "Ese request_id ya se usó con otro cuerpo") {
    super(mensaje)
  }
}

/** Huella del cuerpo, con las llaves ordenadas para que el orden no cuente. */
export function hashDeEntrada(input: unknown) {
  return createHash("sha256").update(JSON.stringify(normalizar(input))).digest("hex")
}

function normalizar(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(normalizar)
  if (valor && typeof valor === "object") {
    return Object.fromEntries(
      Object.entries(valor as Record<string, unknown>)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, normalizar(v)]),
    )
  }
  return valor
}

/**
 * Corre `accion` una sola vez por `request_id`.
 *
 * - Primera vez: la corre y guarda su respuesta.
 * - Mismo `request_id` y mismo cuerpo: devuelve la respuesta guardada sin
 *   volver a correrla, y avisa con `duplicado: true` para la bitácora.
 * - Mismo `request_id` y otro cuerpo: `ConflictoDeIdempotencia` (409). Reusar
 *   la clave para otra cosa es un error del agente, no un reintento.
 *
 * Solo se recuerdan las respuestas que salieron bien (2xx). Un 422 por falta de
 * consentimiento no se congela: si el dueño registra el permiso y el agente
 * reintenta con la misma clave, tiene que poder pasar.
 *
 * OJO para PR4 — esto protege contra el reintento SECUENCIAL, que es el caso
 * real (al agente se le cayó la red y vuelve a pedir). No protege contra dos
 * peticiones SIMULTÁNEAS con la misma clave: las dos pasan el primer `find` y
 * las dos corren `accion`; lo único que se deduplica es la respuesta guardada.
 * Así que `accion` tiene que ser ella misma una transacción con su propia
 * guarda (como hace lib/comercial/store.ts, que busca el `request_id` DENTRO
 * del `$transaction` donde escribe), o un borrador podría crearse dos veces
 * con una sola fila de idempotencia.
 */
export async function conIdempotencia(
  contexto: { request_id: string; agente: Agente; accion: string; input: unknown },
  accion: () => Promise<RespuestaDeAgente>,
): Promise<RespuestaDeAgente & { duplicado: boolean }> {
  const input_hash = hashDeEntrada(contexto.input)

  const previo = await prisma.idempotenciaAgente.findUnique({
    where: { request_id: contexto.request_id },
  })
  if (previo) {
    if (previo.input_hash !== input_hash) throw new ConflictoDeIdempotencia()
    return { status: previo.status_http, cuerpo: previo.respuesta, duplicado: true }
  }

  const respuesta = await accion()

  if (respuesta.status >= 200 && respuesta.status < 300) {
    try {
      await prisma.idempotenciaAgente.create({
        data: {
          request_id: contexto.request_id,
          agente: contexto.agente,
          accion: contexto.accion,
          input_hash,
          status_http: respuesta.status,
          respuesta: JSON.parse(JSON.stringify(respuesta.cuerpo)),
        },
      })
    } catch (error) {
      // Dos peticiones con la misma clave a la vez: ganó la otra. Se devuelve
      // lo que quedó guardado, que es la respuesta buena. Nota que a estas
      // alturas `accion` ya corrió dos veces (ver el aviso de arriba).
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const guardado = await prisma.idempotenciaAgente.findUnique({
          where: { request_id: contexto.request_id },
        })
        if (guardado) {
          if (guardado.input_hash !== input_hash) throw new ConflictoDeIdempotencia()
          return { status: guardado.status_http, cuerpo: guardado.respuesta, duplicado: true }
        }
      }
      throw error
    }
  }

  return { ...respuesta, duplicado: false }
}
