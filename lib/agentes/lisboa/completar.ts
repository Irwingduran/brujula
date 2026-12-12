import type { Prisma } from "@prisma/client"
import { ESTADOS_TAREA } from "@/lib/agentes/estados"
import type { BloqueLisboa, CompletarTareaInput } from "./contrato"

/**
 * Cerrar una tarea y, cuando toca, dejar la siguiente.
 *
 * La usan los dos caminos de escritura: el bloque completo (3.3) y el
 * `POST /tareas/{id}/completar` (3.4). Vive aquí una sola vez a propósito: si
 * las dos rutas tuvieran su copia, una se arreglaría y la otra no.
 *
 * Lo que NUNCA hace: cambiar la etapa del contacto. Lisboa propone; mover a un
 * cliente de etapa es una decisión del dueño.
 */

type Senal = NonNullable<BloqueLisboa["senales"]>[number]
type SiguienteTarea = NonNullable<CompletarTareaInput["siguiente_tarea"]>

export type ResultadoCompletar = {
  tarea_id: string
  estado: "completada"
  siguiente_tarea_id: string | null
  /** Propuesta que NO se creó todavía, y por qué. */
  siguiente_tarea_propuesta: (SiguienteTarea & { motivo_no_aplicada: string }) | null
  senales_guardadas: number
}

/**
 * Qué hacer con la siguiente tarea que propone Lisboa.
 *
 * Tres caminos, y el del medio es el que importa:
 *
 * - Resultado que detiene la secuencia: no se crea. Queda anotada en el evento
 *   como propuesta, porque el dueño puede querer verla.
 * - `borrador_listo`: TAMPOCO se crea todavía. El mensaje no se ha enviado, y
 *   una tarea «sin respuesta» que aparezca en /pendientes antes de que el
 *   mensaje salga haría que Lisboa persiga una respuesta a algo que el cliente
 *   nunca recibió. La crea el PR5 al confirmar «ya lo mandé», contando los
 *   días desde el envío real.
 * - `sin_accion`: se crea ya, porque no hay ningún envío que esperar.
 */
export function decidirSiguienteTarea(resultado: string): "crear" | "proponer" {
  if (resultado === "sin_accion") return "crear"
  return "proponer"
}

function motivoNoAplicada(resultado: string) {
  if (resultado === "borrador_listo") {
    return "Se crea cuando el dueño confirme que mandó el mensaje, contando los días desde el envío"
  }
  return `El resultado "${resultado}" detiene la secuencia`
}

/**
 * Hora de vencimiento: las 10:00 del día que toca, en la zona del contacto.
 *
 * A las 10 porque es hora de oficina y no de madrugada, y en SU zona porque un
 * recordatorio que vence a las 4 a.m. de su hora no sirve de nada.
 */
export function vencimiento(enDias: number, zonaHoraria: string | null, ahora = new Date()): Date {
  const zona = zonaHoraria || "America/Mexico_City"
  const dia = new Date(ahora.getTime() + enDias * 24 * 60 * 60 * 1000)

  try {
    // El día que toca, tal como se escribe en esa zona.
    const fecha = new Intl.DateTimeFormat("sv-SE", {
      timeZone: zona,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(dia)

    // Se parte de las 10:00 UTC de ese día, se mide qué hora local da y se
    // corrige la diferencia. Así no hay que saber el desplazamiento de la
    // zona ni si está en horario de verano.
    const candidato = new Date(`${fecha}T10:00:00Z`)
    const horaLocal = horaEnZona(candidato, zona)
    return new Date(candidato.getTime() + (10 - horaLocal) * 3_600_000)
  } catch {
    // Zona inválida guardada en el contacto: se cae a algo razonable en vez de
    // tumbar la escritura entera.
    console.warn("[lisboa] zona horaria no reconocida; se usa la hora tal cual")
    return dia
  }
}

function horaEnZona(instante: Date, zona: string) {
  const crudo = new Intl.DateTimeFormat("en-US", {
    timeZone: zona,
    hour: "2-digit",
    hour12: false,
  }).format(instante)
  const hora = Number(crudo)
  // Algunos entornos devuelven "24" para la medianoche.
  return hora === 24 ? 0 : hora
}

/**
 * Crea una señal si no hay ya una igual sin atender.
 *
 * La guarda es por (tipo, contacto, tarea, detalle): así un reintento, o dos
 * intentos que choquen con el mismo tope, no apilan la misma señal tres veces
 * en la bandeja del dueño. El detalle entra en la comparación a propósito: dos
 * señales del mismo tipo con detalles distintos son dos cosas distintas que el
 * dueño necesita leer, y descartar la segunda perdía esa información.
 *
 * La misma señal repetida dentro de una sola llamada también se guarda una vez:
 * el `create` anterior no es visible para el `findFirst` siguiente dentro de la
 * transacción, así que lo ya visto se lleva aquí.
 */
export async function guardarSenales(
  tx: Prisma.TransactionClient,
  senales: Senal[],
  contexto: { contactoId: string; tareaId: string | null; borradorId?: string | null },
) {
  let guardadas = 0
  const vistas = new Set<string>()
  for (const senal of senales) {
    const clave = `${senal.tipo}\u0000${senal.detalle}`
    if (vistas.has(clave)) continue
    vistas.add(clave)

    const yaEsta = await tx.senalAgente.findFirst({
      where: {
        agente: "lisboa",
        tipo: senal.tipo,
        detalle: senal.detalle,
        contacto_id: contexto.contactoId,
        tarea_id: contexto.tareaId,
        atendida_at: null,
      },
      select: { id: true },
    })
    if (yaEsta) continue

    await tx.senalAgente.create({
      data: {
        agente: "lisboa",
        tipo: senal.tipo,
        detalle: senal.detalle,
        contacto_id: contexto.contactoId,
        tarea_id: contexto.tareaId,
        borrador_id: contexto.borradorId ?? null,
      },
    })
    guardadas++
  }
  return guardadas
}

export class TareaNoAplicable extends Error {
  constructor(
    readonly codigo: "no_encontrado" | "conflicto",
    mensaje: string,
  ) {
    super(mensaje)
  }
}

/**
 * Cierra la tarea dentro de una transacción que ya está abierta.
 *
 * No escribe el EventoComercial: eso lo hace cada ruta, porque el `request_id`
 * y el `tipo` del evento son distintos en cada camino.
 */
export async function completarTarea(
  tx: Prisma.TransactionClient,
  entrada: {
    tareaId: string
    clienteId?: string
    resultado: string
    siguiente_tarea?: SiguienteTarea | null
    senales?: Senal[]
    borradorId?: string | null
  },
): Promise<ResultadoCompletar> {
  const tarea = await tx.tareaSeguimiento.findUnique({
    where: { id: entrada.tareaId },
    select: { id: true, contacto_id: true, estado: true },
  })
  if (!tarea) throw new TareaNoAplicable("no_encontrado", "Esa tarea no existe")

  // Un id de otro cliente se trata como «no existe»: decirle «existe pero no
  // es tuya» le confirmaría a quien pregunta que ese id es real.
  if (entrada.clienteId && tarea.contacto_id !== entrada.clienteId) {
    throw new TareaNoAplicable("no_encontrado", "Esa tarea no existe")
  }
  if (!["pendiente", "en_proceso"].includes(tarea.estado)) {
    throw new TareaNoAplicable("conflicto", `La tarea ya está en "${tarea.estado}"`)
  }

  await tx.tareaSeguimiento.update({
    where: { id: tarea.id },
    data: {
      estado: "completada" satisfies (typeof ESTADOS_TAREA)[number],
      resultado: entrada.resultado,
      completada_at: new Date(),
    },
  })

  const senales = entrada.senales ?? []
  // Si el resultado pide intervención, se deja la señal aunque Lisboa no la
  // haya mandado: es lo que hace que aparezca en la bandeja de alertas.
  if (entrada.resultado === "requiere_humano" && !senales.some((s) => s.tipo === "requiere_humano")) {
    senales.push({
      tipo: "requiere_humano",
      detalle: "Lisboa cerró la tarea pidiendo que la revise una persona.",
    })
  }

  const senales_guardadas = await guardarSenales(tx, senales, {
    contactoId: tarea.contacto_id,
    tareaId: tarea.id,
    borradorId: entrada.borradorId,
  })

  let siguiente_tarea_id: string | null = null
  let siguiente_tarea_propuesta: ResultadoCompletar["siguiente_tarea_propuesta"] = null

  if (entrada.siguiente_tarea) {
    if (decidirSiguienteTarea(entrada.resultado) === "crear") {
      siguiente_tarea_id = await crearSiguiente(tx, tarea, entrada.siguiente_tarea)
    } else {
      siguiente_tarea_propuesta = {
        ...entrada.siguiente_tarea,
        motivo_no_aplicada: motivoNoAplicada(entrada.resultado),
      }
    }
  }

  return {
    tarea_id: tarea.id,
    estado: "completada",
    siguiente_tarea_id,
    siguiente_tarea_propuesta,
    senales_guardadas,
  }
}

/** Respeta el unique por (contacto, tipo, origen_evento): si ya está, la devuelve. */
async function crearSiguiente(
  tx: Prisma.TransactionClient,
  tarea: { id: string; contacto_id: string },
  siguiente: SiguienteTarea,
) {
  const origen_evento = `tarea:${tarea.id}`

  const yaEsta = await tx.tareaSeguimiento.findFirst({
    where: { contacto_id: tarea.contacto_id, tipo: siguiente.tipo, origen_evento },
    select: { id: true },
  })
  if (yaEsta) return yaEsta.id

  const contacto = await tx.contactoComercial.findUnique({
    where: { id: tarea.contacto_id },
    select: { zona_horaria: true },
  })

  const creada = await tx.tareaSeguimiento.create({
    data: {
      contacto_id: tarea.contacto_id,
      tipo: siguiente.tipo,
      vence_at: vencimiento(siguiente.en_dias, contacto?.zona_horaria ?? null),
      motivo: siguiente.motivo,
      creada_por: "agente:lisboa",
      origen_evento,
      tarea_padre_id: tarea.id,
    },
    select: { id: true },
  })
  return creada.id
}
