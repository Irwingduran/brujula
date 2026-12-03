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

/** La reserva de otra petición sigue en curso y no terminó a tiempo. */
export class IdempotenciaEnCurso extends Error {
  readonly codigo = "conflicto"
  constructor(readonly esperaSegundos = 2) {
    super("Ya hay una solicitud en curso con ese request_id")
  }
}

/** Cuánto se espera a que la otra petición termine, y cada cuánto se mira. */
const ESPERA_MAXIMA_MS = 5_000
const SONDEO_MS = 250

/** TTL de una reserva huérfana: sugerido 120 s, configurable. */
function reservaVencidaSegundos() {
  const crudo = process.env.AGENTES_IDEMPOTENCIA_RESERVA_SEGUNDOS
  const valor = Number(crudo)
  if (crudo && Number.isInteger(valor) && valor >= 1) return valor
  if (crudo) console.warn("[agentes] AGENTES_IDEMPOTENCIA_RESERVA_SEGUNDOS no es un entero válido; se usan 120 s.")
  return 120
}

type Opciones = { esperaMaximaMs?: number; sondeoMs?: number }

/**
 * Corre `accion` una sola vez por (agente, request_id).
 *
 * El orden importa y es lo que cambió en el PR B: PRIMERO se reserva la fila,
 * después se corre la acción. Antes se buscaba, se corría y recién al final se
 * guardaba, así que dos peticiones simultáneas con la misma clave la corrían
 * las dos y solo se deduplicaba la respuesta. Ahora la reserva es un INSERT, y
 * la llave primaria decide quién gana: la que choca espera o recibe lo guardado.
 *
 * - Primera vez: reserva, corre y guarda la respuesta.
 * - Misma clave y mismo cuerpo, ya completada: devuelve lo guardado con
 *   `duplicado: true`, sin volver a correr nada.
 * - Misma clave y otro cuerpo: `ConflictoDeIdempotencia` (409). Reusar la clave
 *   para otra cosa es un error del agente, no un reintento.
 * - Misma clave con la otra petición todavía en curso: espera hasta ~5 s; si
 *   termina, devuelve su respuesta; si no, `IdempotenciaEnCurso` (409 con
 *   Retry-After).
 *
 * Solo se recuerdan las respuestas que salieron bien (2xx): un 422 por falta de
 * consentimiento libera la reserva, para que el agente pueda reintentar con la
 * misma clave cuando el dueño registre el permiso.
 *
 * NOTA para PR4 — esto garantiza que la acción corre una vez por clave, pero
 * sigue siendo defensa en profundidad: la escritura de verdad debe ir en su
 * propia transacción con su propia guarda (como lib/comercial/store.ts, que
 * busca el request_id DENTRO del $transaction donde escribe). Si alguna acción
 * llegara a tardar más que el TTL de la reserva, dos peticiones podrían
 * solaparse y haría falta un token de reserva por intento.
 */
export async function conIdempotencia(
  contexto: { request_id: string; agente: Agente; accion: string; input: unknown },
  accion: () => Promise<RespuestaDeAgente>,
  opciones: Opciones = {},
): Promise<RespuestaDeAgente & { duplicado: boolean }> {
  const input_hash = hashDeEntrada(contexto.input)
  const llave = { agente: contexto.agente, request_id: contexto.request_id }
  const esperaMaximaMs = opciones.esperaMaximaMs ?? ESPERA_MAXIMA_MS
  const sondeoMs = opciones.sondeoMs ?? SONDEO_MS

  // Dos vueltas como tope: la segunda solo ocurre si la reserva de la otra
  // petición desapareció (falló y la liberó) mientras esperábamos.
  for (let vuelta = 0; vuelta < 2; vuelta++) {
    const reservada = await reservar(contexto, input_hash)
    if (reservada) return await ejecutarYGuardar(llave, accion)

    const previo = await prisma.idempotenciaAgente.findUnique({ where: { agente_request_id: llave } })
    if (!previo) continue // se liberó entre el INSERT y el SELECT: reintenta

    if (previo.input_hash !== input_hash) throw new ConflictoDeIdempotencia()

    if (previo.estado === "completada") return guardada(previo)

    // Está en curso. Si la reserva ya venció, se puede tomar.
    if (await tomarReservaVencida(llave)) return await ejecutarYGuardar(llave, accion)

    const esperado = await esperarAQueTermine(llave, input_hash, esperaMaximaMs, sondeoMs)
    if (esperado === "desaparecio") continue
    if (esperado) return esperado

    throw new IdempotenciaEnCurso(Math.ceil(esperaMaximaMs / 1000))
  }

  throw new IdempotenciaEnCurso(Math.ceil(esperaMaximaMs / 1000))
}

/** `true` si esta petición se quedó con la reserva. */
async function reservar(
  contexto: { request_id: string; agente: Agente; accion: string },
  input_hash: string,
) {
  try {
    await prisma.idempotenciaAgente.create({
      data: {
        agente: contexto.agente,
        request_id: contexto.request_id,
        accion: contexto.accion,
        input_hash,
        estado: "en_curso",
      },
    })
    return true
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return false
    throw error
  }
}

type Llave = { agente: string; request_id: string }

/**
 * Corre la acción con la reserva ya tomada. Si sale 2xx, la fila pasa a
 * completada; si no, se libera para que el agente pueda reintentar.
 */
async function ejecutarYGuardar(
  llave: Llave,
  accion: () => Promise<RespuestaDeAgente>,
): Promise<RespuestaDeAgente & { duplicado: boolean }> {
  let respuesta: RespuestaDeAgente
  try {
    respuesta = await accion()
  } catch (error) {
    await liberar(llave)
    throw error
  }

  if (respuesta.status >= 200 && respuesta.status < 300) {
    await completar(llave, respuesta)
  } else {
    await liberar(llave)
  }

  return { ...respuesta, duplicado: false }
}

/**
 * Marca la reserva como completada con su respuesta. Reintenta una vez si el
 * UPDATE falla, y si vuelve a fallar NO lanza: la acción ya se ejecutó y su
 * respuesta es buena, así que tumbarla aquí sería lo peor de los dos mundos
 * —el efecto hecho y el agente creyendo que falló—, y un reintento del agente
 * repetiría el efecto de verdad.
 *
 * El precio de no lanzar es que la reserva se queda en `en_curso`: un reintento
 * con la misma clave esperará y recibirá un 409, y la purga la recoge cuando
 * venza. Es un precio chico comparado con duplicar la escritura.
 */
async function completar(llave: Llave, respuesta: RespuestaDeAgente) {
  const datos = {
    estado: "completada",
    status_http: respuesta.status,
    respuesta: JSON.parse(JSON.stringify(respuesta.cuerpo)),
  }
  for (const intento of [1, 2]) {
    try {
      await prisma.idempotenciaAgente.update({ where: { agente_request_id: llave }, data: datos })
      return
    } catch (error) {
      if (intento === 2) {
        console.error(
          "[agentes] No se pudo cerrar la reserva de idempotencia; la respuesta se devuelve igual:",
          error,
        )
      }
    }
  }
}

/** Borra la reserva, y solo la reserva: nunca una respuesta ya guardada. */
async function liberar(llave: Llave) {
  await prisma.idempotenciaAgente
    .deleteMany({ where: { ...llave, estado: "en_curso" } })
    .catch((error) => console.error("[agentes] No se pudo liberar la reserva de idempotencia:", error))
}

/**
 * Toma una reserva abandonada (la función murió a medias). El `updateMany`
 * condicional es la carrera: solo quien obtiene `count === 1` sigue.
 */
async function tomarReservaVencida(llave: Llave) {
  const corte = new Date(Date.now() - reservaVencidaSegundos() * 1000)
  const { count } = await prisma.idempotenciaAgente.updateMany({
    where: { ...llave, estado: "en_curso", created_at: { lt: corte } },
    data: { created_at: new Date() },
  })
  return count === 1
}

/**
 * Espera a que la otra petición termine. Devuelve su respuesta, "desaparecio"
 * si liberó la reserva, o null si se agotó el tiempo.
 */
async function esperarAQueTermine(
  llave: Llave,
  input_hash: string,
  esperaMaximaMs: number,
  sondeoMs: number,
) {
  const limite = Date.now() + esperaMaximaMs
  while (Date.now() < limite) {
    await new Promise((listo) => setTimeout(listo, sondeoMs))
    const fila = await prisma.idempotenciaAgente.findUnique({ where: { agente_request_id: llave } })
    if (!fila) return "desaparecio" as const
    if (fila.input_hash !== input_hash) throw new ConflictoDeIdempotencia()
    if (fila.estado === "completada") return guardada(fila)
  }
  return null
}

/** La respuesta guardada, contemplando que las columnas son nullable. */
function guardada(fila: { status_http: number | null; respuesta: unknown }) {
  return {
    status: fila.status_http ?? 200,
    cuerpo: (fila.respuesta ?? null) as unknown,
    duplicado: true,
  }
}
