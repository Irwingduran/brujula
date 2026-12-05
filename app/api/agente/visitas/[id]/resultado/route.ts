import { NextResponse } from "next/server"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { autorizarAgenteDetallado } from "@/lib/visitas/agente-auth"
import { respuestaDeFachada } from "@/lib/agentes/core/fachada"
import { ResultadoAgenteSchema, depurarResultado, type CapturaSubida } from "@/lib/visitas/agente-resultado"
import { aprobarVisitaAgente, visitasAutomaticas } from "@/lib/visitas/aprobar"
import { encargarSiProcede } from "@/lib/validador/encargar"

export const runtime = "nodejs"

// POST /api/agente/visitas/{id}/resultado — camino de regreso del agente
// (docs/AGENTE_VISITA_EXTERNA.md, sección 2). Guarda el cuerpo tal cual en
// resultado_raw y aparte lo depurado con las reglas. En fase sombra la visita
// queda `lista` y no toca el resultado público hasta que el admin la apruebe.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const permiso = await autorizarAgenteDetallado(request, { accion: "visita.resultado", recurso: `visita:${id}` })
  if (permiso !== "ok") return respuestaDeFachada(permiso)

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Cuerpo inválido" }, { status: 422 })
  }
  const parsed = ResultadoAgenteSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Resultado inválido", detalles: parsed.error.issues.slice(0, 20) }, { status: 422 })
  }

  const visita = await prisma.visitaAgente.findUnique({
    where: { id },
    select: { id: true, estado: true, recibido_at: true, capturas: true, lead_id: true },
  })
  if (!visita) {
    return NextResponse.json({ error: "Visita desconocida" }, { status: 404 })
  }
  if (visita.recibido_at) {
    return NextResponse.json({ error: "La visita ya tenía resultado; se conserva el primero", estado: visita.estado }, { status: 409 })
  }

  const r = parsed.data
  const subidas = (visita.capturas as unknown as CapturaSubida[] | null) ?? []
  const depurado = depurarResultado(r, subidas)
  const revisados = Object.keys(depurado.criterios).length

  await prisma.visitaAgente.update({
    where: { id },
    data: {
      estado: r.estado,
      recibido_at: new Date(),
      duracion_s: r.duracion_s ?? null,
      resultado_raw: body as Prisma.InputJsonValue,
      negocio_encontrado: (r.negocio_encontrado ?? null) as Prisma.InputJsonValue,
      confianza: r.negocio_encontrado?.confianza ?? null,
      criterios: depurado.criterios,
      evidencia: depurado.evidencia as unknown as Prisma.InputJsonObject,
      descartados: depurado.descartados,
      competidor: r.competidor ?? null,
      mensaje: depurado.mensaje,
      notas: r.notas,
      errores: r.errores,
    },
  })

  console.info(`[visita-agente] resultado ${id}: ${r.estado}, ${revisados} criterios, ${depurado.descartados.length} descartados, confianza=${r.negocio_encontrado?.confianza ?? "-"}`)

  // Fuera de la fase sombra (AGENTE_VISITAS_AUTOMATICAS=1) la visita se
  // aprueba sola; con confianza baja se deja para revisión igual.
  let estado: string = r.estado
  if (r.estado === "lista" && revisados > 0 && visitasAutomaticas() && r.negocio_encontrado?.confianza !== "baja") {
    const aprobada = await aprobarVisitaAgente(id, "aprobación automática")
    if (aprobada.ok) estado = "aprobada"
    else console.error(`[visita-agente] no se pudo aprobar sola ${id}: ${aprobada.error}`)
  }

  // Con la visita recibida, el negocio puede tener ya los dos lados: encargo
  // automático de la conciliación a Estocolmo (el interruptor y las guardas
  // viven en encargarSiProcede). Nunca tira el webhook: el resultado de la
  // visita ya quedó guardado arriba.
  if (visita.lead_id && r.estado === "lista" && revisados > 0) {
    try {
      const auto = await encargarSiProcede(visita.lead_id)
      console.info(`[visita-agente] validación automática ${id}: ${auto.encargado ? auto.motivo : `no (${auto.motivo})`}`)
    } catch (e) {
      console.error(`[visita-agente] validación automática ${id} falló:`, e)
    }
  }

  return NextResponse.json({
    ok: true,
    estado,
    revisados,
    descartados: depurado.descartados,
  })
}
