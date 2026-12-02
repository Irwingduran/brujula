import { NextResponse } from "next/server"

// M-1 — Cierre de una sesión que ya no sirve.
//
// Hace falta porque un JWT revocado sigue estando firmado y válido hasta que
// vence: mientras la cookie esté ahí, cada visita al panel vuelve a descubrir
// que la sesión no sirve. Esta ruta la borra y manda al login con su aviso.
//
// Es GET a propósito, aunque tenga efecto: lo único que hace es cerrar una
// sesión que de todos modos ya está revocada, así que un CSRF que la dispare
// no consigue nada que la persona no pudiera hacer sola. A cambio, se puede
// llegar aquí con un `redirect()` desde el servidor, que es justo lo que se
// necesita. No pide sesión (puede no haber ninguna utilizable) y el destino
// es fijo: nunca sale de la petición, así que no hay redirección abierta.
//
// Vive fuera del matcher del middleware (/admin/:path*), así que no depende
// de él para ser alcanzable.

export const runtime = "nodejs"

/** NextAuth parte los JWT grandes en fragmentos `.0`, `.1`, … */
const NOMBRES = ["next-auth.session-token", "__Secure-next-auth.session-token"].flatMap((base) => [
  base,
  ...[0, 1, 2, 3, 4].map((i) => `${base}.${i}`),
])

export async function GET(request: Request) {
  // Solo el origen sale de la petición; la ruta de destino es fija.
  const respuesta = NextResponse.redirect(
    new URL("/admin/login?motivo=sesion-revocada", request.url),
    { status: 303 },
  )

  for (const nombre of NOMBRES) {
    respuesta.cookies.set(nombre, "", {
      maxAge: 0,
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      // Las variantes __Secure- solo se borran si la cookie se marca Secure.
      secure: nombre.startsWith("__Secure-"),
    })
  }

  respuesta.headers.set("Cache-Control", "no-store")
  return respuesta
}
