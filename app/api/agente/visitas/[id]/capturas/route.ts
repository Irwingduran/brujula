import { NextResponse } from "next/server"
import * as Sentry from "@sentry/nextjs"
import { put } from "@vercel/blob"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { autorizarAgenteDetallado } from "@/lib/visitas/agente-auth"
import { respuestaDeFachada } from "@/lib/agentes/core/fachada"
import { VISITA_ITEMS } from "@/lib/visitas/items"
import type { CapturaSubida } from "@/lib/visitas/agente-resultado"

export const runtime = "nodejs"

const MAX_BYTES = 2 * 1024 * 1024
const MAX_CAPTURAS = 40
const TIPOS: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }
const CRITERIOS = new Set(VISITA_ITEMS.map((i) => i.id))

// POST /api/agente/visitas/{id}/capturas — multipart, una imagen por petición
// (campo `archivo`, opcional `criterio`). Se guarda en Vercel Blob y la URL
// queda en `capturas` para casarla con el resultado cuando llegue.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const permiso = await autorizarAgenteDetallado(request, { accion: "visita.captura", recurso: `visita:${id}` })
  if (permiso !== "ok") return respuestaDeFachada(permiso)
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json({ error: "Capturas no configuradas; manda captura: null" }, { status: 503 })
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ error: "Se esperaba multipart/form-data" }, { status: 422 })
  }
  const archivo = form.get("archivo")
  if (!(archivo instanceof File)) {
    return NextResponse.json({ error: "Falta el campo archivo" }, { status: 422 })
  }
  const ext = TIPOS[archivo.type]
  if (!ext) {
    return NextResponse.json({ error: "Sólo png, jpg o webp" }, { status: 422 })
  }
  if (archivo.size > MAX_BYTES) {
    return NextResponse.json({ error: "La captura pasa de 2 MB" }, { status: 422 })
  }
  const criterioRaw = form.get("criterio")
  const criterio = typeof criterioRaw === "string" && CRITERIOS.has(criterioRaw) ? criterioRaw : null

  const visita = await prisma.visitaAgente.findUnique({ where: { id }, select: { id: true, capturas: true } })
  if (!visita) {
    return NextResponse.json({ error: "Visita desconocida" }, { status: 404 })
  }
  const previas = (visita.capturas as unknown as CapturaSubida[] | null) ?? []
  if (previas.length >= MAX_CAPTURAS) {
    return NextResponse.json({ error: `Máximo ${MAX_CAPTURAS} capturas por visita` }, { status: 422 })
  }

  const nombre = archivo.name?.trim() || `${criterio ?? "captura"}-${previas.length + 1}.${ext}`

  // El almacenamiento y la base son las piezas que fallan desde fuera (token
  // vencido, store que no es del proyecto). Sin esto el agente recibía un 500
  // sin cuerpo y no había manera de saber qué revisar.
  try {
    const blob = await put(`visitas/${id}/${previas.length + 1}-${criterio ?? "captura"}.${ext}`, archivo, {
      access: "public",
      contentType: archivo.type,
      addRandomSuffix: true,
    })

    const nueva: CapturaSubida = { criterio, url: blob.url, nombre, bytes: archivo.size, subida_at: new Date().toISOString() }
    await prisma.visitaAgente.update({
      where: { id },
      data: { capturas: [...previas, nueva] as unknown as Prisma.InputJsonArray },
    })

    return NextResponse.json({ url: blob.url, criterio, nombre })
  } catch (error) {
    const evento = Sentry.captureException(error, { tags: { ruta: "agente-capturas" }, extra: { visita: id, criterio } })
    const motivo = error instanceof Error ? error.message : "desconocido"
    return NextResponse.json({ error: `No se pudo guardar la captura: ${motivo}`, evento }, { status: 502 })
  }
}
