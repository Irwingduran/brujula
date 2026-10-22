import { NextResponse } from "next/server"
import { Prisma } from "@prisma/client"
import { ContactoSchema } from "./contracts"
import { CommercialError, guardarContacto } from "./store"

export async function guardar(request: Request, id?: string) {
  const body = await request.json().catch(() => null)
  const parsed = ContactoSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues.map(i => i.message).join(". ") }, { status: 400 })
  try {
    return NextResponse.json(await guardarContacto(parsed.data, id), { status: id ? 200 : 201 })
  } catch (error) {
    if (error instanceof CommercialError) return NextResponse.json({ error: error.message, ...(error.code ? { code: error.code } : {}) }, { status: error.status })
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)) {
      return NextResponse.json({ error: "Hay otro registro o cambio con estos datos. Recarga y revisa antes de reintentar." }, { status: 409 })
    }
    console.error("Error guardando contacto comercial", error)
    return NextResponse.json({ error: "No se pudo guardar el contacto" }, { status: 500 })
  }
}
