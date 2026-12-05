import { createHash } from "node:crypto"
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { autorizarValidadorDetallado } from "@/lib/validador/auth"
import { respuestaDeFachada } from "@/lib/agentes/core/fachada"

export const runtime = "nodejs"

// GET /api/validador/{id}/payload — el cuerpo del encargo, a pedido.
//
// La plataforma de Estocolmo trunca las cadenas largas del cuerpo del webhook
// (confirmado el 23 nov 2026 tras tres payloads «cortados» que de este lado
// salieron completos). Acordado con él: el webhook sigue saliendo pero sólo
// le sirve de timbre — toma el `id` y recoge el payload completo aquí.
//
// El header X-Payload-Sha256 es la huella DEL CUERPO DE ESTA RESPUESTA, para
// que verifique la descarga. Puede no coincidir con la huella logueada al
// enviar el webhook: Postgres (jsonb) no garantiza el orden de las llaves al
// releer. Lo que firma este header es lo que este GET entrega, que es lo que
// él va a procesar.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const permiso = await autorizarValidadorDetallado(request, { accion: "validacion.payload", recurso: `validacion:${id}`, escribe: false })
  if (permiso !== "ok") return respuestaDeFachada(permiso)

  const v = await prisma.validacion.findUnique({ where: { id }, select: { enviado: true } })
  if (!v) {
    return NextResponse.json({ error: "Validación desconocida" }, { status: 404 })
  }

  // Las filas varadas de antes del 23 nov pueden traer id vacío dentro del
  // payload; se corrige al servir para que su `id` siempre sea utilizable.
  const payload = { ...(v.enviado as Record<string, unknown>), id }
  const cuerpo = JSON.stringify(payload)

  return new Response(cuerpo, {
    status: 200,
    headers: {
      "content-type": "application/json",
      "x-payload-sha256": createHash("sha256").update(cuerpo).digest("hex"),
      "cache-control": "no-store",
    },
  })
}
