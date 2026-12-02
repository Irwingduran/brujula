import { NextResponse } from "next/server"
import { requireSuperadmin } from "@/lib/auth/require-admin"
import { estadoEntorno } from "@/lib/auth/entorno-login.mjs"

// M-3 — Para que el dueño pueda ver, sin abrir Vercel, si el panel está
// configurado. Devuelve SOLO booleanos: nunca un valor de variable, ni
// siquiera truncado. Es de superadmin porque dice qué defensas están puestas.
export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  const noAutorizado = await requireSuperadmin()
  if (noAutorizado) return noAutorizado

  return NextResponse.json(estadoEntorno(), {
    headers: { "Cache-Control": "no-store" },
  })
}
