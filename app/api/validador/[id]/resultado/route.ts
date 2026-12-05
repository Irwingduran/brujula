import { NextResponse } from "next/server"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { autorizarValidadorDetallado } from "@/lib/validador/auth"
import { respuestaDeFachada } from "@/lib/agentes/core/fachada"
import { LIMITE_BYTES, ResultadoValidadorSchema, esPublicable, esResultadoFinal } from "@/lib/validador/resultado"
import { publicacionAutomatica } from "@/lib/ajustes"
import { claveDeEvento, registrarEventoDominio } from "@/lib/agentes/eventos-dominio"

export const runtime = "nodejs"

// POST /api/validador/{id}/resultado — camino de regreso del agente validador.
// Guarda el cuerpo tal cual en resultado_raw y aparte lo validado. Desde el
// 22 nov 2026 el resultado de Estocolmo ES el diagnóstico que ve el negocio:
// con publicación automática (el default) se publica al llegar; en modo
// manual queda `recibida` hasta que el admin lo apruebe con el botón. Un
// resultado final SIN componentes nunca se publica solo: queda a revisión.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const permiso = await autorizarValidadorDetallado(request, { accion: "validacion.resultado", recurso: `validacion:${id}` })
  if (permiso !== "ok") return respuestaDeFachada(permiso)

  const crudo = await request.text()
  if (crudo.length > LIMITE_BYTES) {
    return NextResponse.json({ error: `Cuerpo demasiado grande (máximo ${LIMITE_BYTES} bytes)` }, { status: 413 })
  }
  let body: unknown
  try {
    body = JSON.parse(crudo)
  } catch {
    return NextResponse.json({ error: "Cuerpo inválido" }, { status: 422 })
  }
  const parsed = ResultadoValidadorSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Resultado inválido", detalles: parsed.error.issues.slice(0, 20) }, { status: 422 })
  }

  const validacion = await prisma.validacion.findUnique({
    where: { id },
    select: { id: true, estado: true, recibido_at: true },
  })
  if (!validacion) {
    return NextResponse.json({ error: "Validación desconocida" }, { status: 404 })
  }
  if (validacion.recibido_at) {
    return NextResponse.json(
      { error: "La validación ya tenía resultado; se conserva el primero", estado: validacion.estado },
      { status: 409 },
    )
  }

  const r = parsed.data

  // «En espera» no es un resultado: queda como traza (crudo y errores) sin
  // recibido_at, así el resultado real de después entra sin chocar con el 409.
  // Varios en_espera seguidos se van pisando entre sí: sólo importa el último.
  if (!esResultadoFinal(r)) {
    await prisma.validacion.update({
      where: { id },
      data: {
        estado: "en_espera",
        resultado_raw: body as Prisma.InputJsonValue,
        errores: r.errores ?? [],
      },
    })
    console.info(`[validador] en_espera ${id}: versión ${r.version}`)
    return NextResponse.json({ ok: true, estado: "en_espera", revision_pendiente: false })
  }

  // Publica solo si el resultado trae con qué (componentes) y el interruptor
  // de publicación está en automático. `resultado` guarda lo validado por el
  // esquema (sin campos ilegibles); el crudo queda intacto en resultado_raw.
  const publicar = esPublicable(r) && (await publicacionAutomatica())
  // Si se publica, el aviso del hito va en la MISMA transacción: publicar es lo
  // que arranca el seguimiento del cliente, y no debe poder quedar publicado
  // sin que nadie se entere. Si no se publica, no hay hito todavía: lo habrá
  // cuando el dueño apriete el botón (lib/validador/publicar.ts).
  await prisma.$transaction(async (tx) => {
    const actualizada = await tx.validacion.update({
      where: { id },
      data: {
        estado: publicar ? "publicada" : "recibida",
        recibido_at: new Date(),
        publicado_at: publicar ? new Date() : null,
        duracion_s: r.duracion_s ?? null,
        resultado_raw: body as Prisma.InputJsonValue,
        resultado: r as unknown as Prisma.InputJsonValue,
        errores: r.errores ?? [],
      },
      select: { lead_id: true },
    })
    if (publicar) {
      await registrarEventoDominio(tx, {
        tipo: "validacion.publicada",
        clave: claveDeEvento("validacion.publicada", id),
        payload: { validacion_id: id, lead_id: actualizada.lead_id },
      })
    }
  })

  console.info(
    `[validador] resultado ${id}: versión ${r.version}, veredicto ${r.veredicto ?? "-"}, ${r.componentes?.length ?? 0} componentes, ${publicar ? "publicado" : "a revisión"}`,
  )

  return NextResponse.json({ ok: true, estado: publicar ? "publicada" : "recibida", revision_pendiente: !publicar })
}
