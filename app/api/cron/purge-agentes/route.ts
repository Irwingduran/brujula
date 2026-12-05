import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { cronAutorizado } from "@/lib/auth/cron"
import { corteDeRetencion, diasDeRetencion } from "@/lib/agentes/core/retencion"
import { procesarEventosDeDominio } from "@/lib/agentes/procesar-eventos"

// Purga por retención de las dos tablas que crecen solas: la bitácora de los
// agentes y los registros de idempotencia. Ninguna tenía purga, y la bitácora
// escribe una fila por llamada.
//
// Invocada por Vercel Cron (ver vercel.json), sin sesión de usuario: se
// autentica con el mismo CRON_SECRET y el mismo helper que la purga de
// WizardSession, y responde igual (500 sin secreto, 401 si no coincide).
//
// Desde el PR6 también procesa la bandeja de EventoDominio, o sea convierte
// los diagnósticos terminados en tareas de seguimiento. Vive aquí y no en una
// ruta propia por una razón aburrida: el plan de Vercel tiene tope de crons y
// vercel.json ya trae dos. Agregar un tercero puede tumbar el deploy, y esta
// corrida ya es la del mantenimiento diario de los agentes. Para correrlo a
// mano está `pnpm agentes:procesar-eventos`.
export const runtime = "nodejs"

/** Filas por vuelta. En lotes para no pasarse del límite de la función. */
const LOTE = 5_000
/** Tope de tiempo; si se corta, la corrida del día siguiente sigue. */
const MAX_MS = 40_000

type Opciones = { lote?: number; maxMs?: number }

/** Un entero del query string dentro de [minimo, maximo]; si no, `undefined`. */
function enRango(crudo: string | null, minimo: number, maximo: number) {
  if (crudo === null) return undefined
  const valor = Number(crudo)
  if (!Number.isInteger(valor) || valor < minimo || valor > maximo) return undefined
  return valor
}

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) {
    console.error("CRON_SECRET no configurado; se rechaza la purga por seguridad")
    return NextResponse.json({ error: "Cron no configurado" }, { status: 500 })
  }
  if (!cronAutorizado(request)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }

  // Solo para las pruebas: lotes chicos para ver varias vueltas sin sembrar
  // miles de filas. No cambia nada en producción.
  //
  // Van acotados porque entran por la URL: un `lote=-1` haría que el DELETE
  // con LIMIT negativo falle, y un `max_ms` enorme dejaría la función corriendo
  // hasta que la corte el runtime. Fuera de rango se usa el valor por defecto.
  const url = new URL(request.url)
  const opciones: Opciones = {
    lote: enRango(url.searchParams.get("lote"), 1, LOTE),
    maxMs: enRango(url.searchParams.get("max_ms"), 1, MAX_MS),
  }

  // El proceso de eventos va PRIMERO y en su propio try: crear el trabajo del
  // día importa más que recortar tablas, y si la purga falla no debe quedarse
  // sin hacer. Al revés tampoco: un evento roto no impide purgar.
  let eventos = null
  try {
    eventos = await procesarEventosDeDominio()
    console.info(
      `[cron-agentes] eventos: ${eventos.revisados} revisados, ${eventos.tareas_creadas} tareas nuevas, ` +
        `${eventos.ya_existian} ya existían, ${eventos.senales} señales, ${eventos.pendientes} pendientes, ` +
        `${eventos.descartados} descartados`,
    )
  } catch (error) {
    console.error("[cron-agentes] el proceso de eventos falló:", error)
  }

  try {
    const resultado = await purgar(opciones)
    console.info(
      `[purga-agentes] bitácora: ${resultado.purged.auditoria} filas, ` +
        `idempotencia: ${resultado.purged.idempotencia} filas` +
        (resultado.truncado ? " (truncado por tiempo; sigue mañana)" : ""),
    )
    return NextResponse.json({ ...resultado, eventos })
  } catch (error) {
    console.error("[purga-agentes] falló:", error)
    return NextResponse.json({ error: "Error en la purga", eventos }, { status: 500 })
  }
}

async function purgar({ lote = LOTE, maxMs = MAX_MS }: Opciones) {
  const limite = Date.now() + maxMs
  const quedaTiempo = () => Date.now() < limite

  const corteAuditoria = corteDeRetencion(diasDeRetencion("AGENTES_AUDITORIA_RETENCION_DIAS"))
  const corteIdempotencia = corteDeRetencion(diasDeRetencion("AGENTES_IDEMPOTENCIA_RETENCION_DIAS"))

  let auditoria = 0
  let idempotencia = 0
  let truncado = false

  // Se borra por id para que el LIMIT del subquery sea estable.
  while (quedaTiempo()) {
    const borradas = await prisma.$executeRaw`
      DELETE FROM "AuditoriaAgente"
      WHERE "id" IN (
        SELECT "id" FROM "AuditoriaAgente"
        WHERE "created_at" < ${corteAuditoria}
        ORDER BY "created_at"
        LIMIT ${lote}
      )`
    auditoria += borradas
    if (borradas < lote) break
  }
  if (!quedaTiempo()) truncado = true

  // Llave compuesta: el subquery devuelve las dos columnas. Esto también se
  // lleva las reservas `en_curso` ya caducadas, que es lo correcto.
  while (quedaTiempo()) {
    const borradas = await prisma.$executeRaw`
      DELETE FROM "IdempotenciaAgente"
      WHERE ("agente", "request_id") IN (
        SELECT "agente", "request_id" FROM "IdempotenciaAgente"
        WHERE "created_at" < ${corteIdempotencia}
        ORDER BY "created_at"
        LIMIT ${lote}
      )`
    idempotencia += borradas
    if (borradas < lote) break
  }
  if (!quedaTiempo()) truncado = true

  return { ok: true, purged: { auditoria, idempotencia }, truncado }
}
