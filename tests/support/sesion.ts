// QA-008 — Inicio de sesión contra el servidor de pruebas (NextAuth por
// credenciales). Devuelve la cookie de sesión para mandarla en cada petición.
// Las credenciales solo existen en la base local que se borra al terminar.
const galletas = (r: Response) =>
  r.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ")

export async function iniciarSesion(
  api: string,
  credenciales: { email: string; password: string },
) {
  const csrf = await fetch(`${api}/api/auth/csrf`)
  const { csrfToken } = await csrf.json()
  const login = await fetch(`${api}/api/auth/callback/credentials`, {
    method: "POST",
    redirect: "manual",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: galletas(csrf) },
    body: new URLSearchParams({ ...credenciales, csrfToken, json: "true" }),
  })
  const cookie = galletas(login)
  if (!cookie.includes("next-auth.session-token")) {
    throw new Error(`No se pudo iniciar sesión como ${credenciales.email}`)
  }
  return cookie
}
