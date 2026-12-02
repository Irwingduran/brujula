// M-1 — El bucle, contra el servidor real.
//
// Ojo para quien venga después: en el entorno de pruebas el `getToken()` del
// middleware no reconoce la cookie, así que el bucle original NO se reproducía
// por HTTP aquí aunque estaba presente en producción. Lo que estas pruebas
// fijan es el recorrido completo de saltos: cada salto se sigue a mano y se
// comprueba que termine en el login, sin volver al panel.
import { afterAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { hash } from "bcryptjs"
import { base } from "../support/base"
import { ADMIN_PRUEBA } from "../support/entorno.mjs"
import { iniciarSesion } from "../support/sesion"
import { PUERTO_API } from "../support/vitest-servidor"

const API = `http://127.0.0.1:${PUERTO_API}`
const CONTRASENA = "contrasena-de-pruebas-larga"

async function usuarioConSesion() {
  const email = `bucle-${randomUUID()}@pruebas.local`
  const u = await base.user.create({
    data: {
      name: "Sesión revocada",
      email,
      password_hash: await hash(CONTRASENA, 4),
      role: "admin",
      active: true,
    },
  })
  const cookie = await iniciarSesion(API, { email, password: CONTRASENA })
  return { u, cookie }
}

/** Sigue las redirecciones a mano, hasta un tope, y devuelve el recorrido. */
async function recorrido(desde: string, cookie: string, tope = 8) {
  const saltos: { ruta: string; status: number; destino: string | null }[] = []
  let ruta = desde
  for (let i = 0; i < tope; i++) {
    const r = await fetch(`${API}${ruta}`, { headers: { Cookie: cookie }, redirect: "manual" })
    const destino = r.headers.get("location")
    saltos.push({ ruta, status: r.status, destino })
    if (!destino) break
    ruta = new URL(destino, API).pathname + (new URL(destino, API).search || "")
  }
  return saltos
}

afterAll(async () => {
  await base.user.deleteMany({ where: { email: { contains: "@pruebas.local" }, name: "Sesión revocada" } })
  await base.$disconnect()
})

describe("una sesión revocada se cierra sin dar vueltas", () => {
  it("un usuario desactivado llega al login y la cookie queda borrada", async () => {
    const { u, cookie } = await usuarioConSesion()
    await base.user.update({ where: { id: u.id }, data: { active: false } })

    const saltos = await recorrido("/admin", cookie)
    const rutas = saltos.map((s) => s.ruta)

    // Pasa por el cierre de sesión y termina en el login con su aviso.
    expect(rutas).toContain("/api/sesion/expirada")
    expect(saltos.at(-1)?.status).toBe(200)
    expect(rutas.at(-1)).toContain("/admin/login")
    expect(rutas.at(-1)).toContain("motivo=sesion-revocada")

    // Lo que importa: no vuelve al panel. Eso era el bucle.
    expect(rutas.filter((r) => r === "/admin")).toHaveLength(1)
  })

  it("el cierre responde 303, borra la cookie y no se cachea", async () => {
    const { u, cookie } = await usuarioConSesion()
    await base.user.update({ where: { id: u.id }, data: { active: false } })

    const r = await fetch(`${API}/api/sesion/expirada`, { headers: { Cookie: cookie }, redirect: "manual" })
    expect(r.status).toBe(303)
    expect(r.headers.get("location")).toContain("/admin/login?motivo=sesion-revocada")
    expect(r.headers.get("cache-control")).toContain("no-store")
    const galletas = r.headers.getSetCookie().join("\n")
    expect(galletas).toContain("next-auth.session-token=")
    expect(galletas).toContain("Max-Age=0")
  })

  it("el login se ve con una cookie vieja (esto rompía el bucle)", async () => {
    const { u, cookie } = await usuarioConSesion()
    await base.user.update({ where: { id: u.id }, data: { active: false } })

    const r = await fetch(`${API}/admin/login`, { headers: { Cookie: cookie }, redirect: "manual" })
    expect(r.status).toBe(200)
    expect(r.headers.get("location")).toBeNull()
  })

  it("mismo recorrido con un usuario borrado", async () => {
    const { u, cookie } = await usuarioConSesion()
    await base.user.delete({ where: { id: u.id } })

    const saltos = await recorrido("/admin", cookie)
    expect(saltos.map((s) => s.ruta)).toContain("/api/sesion/expirada")
    expect(saltos.at(-1)?.status).toBe(200)
    expect(saltos.at(-1)?.ruta).toContain("/admin/login")

    const soloLogin = await fetch(`${API}/admin/login`, { headers: { Cookie: cookie }, redirect: "manual" })
    expect(soloLogin.status).toBe(200)
  })
})

describe("el login sigue sacando a quien ya entró", () => {
  it("con sesión vigente manda al panel; sin cookie se ve el formulario", async () => {
    const cookie = await iniciarSesion(API, ADMIN_PRUEBA)
    const conSesion = await fetch(`${API}/admin/login`, { headers: { Cookie: cookie }, redirect: "manual" })
    expect(conSesion.status).toBeGreaterThanOrEqual(300)
    expect(conSesion.headers.get("location")).toContain("/admin")
    expect(conSesion.headers.get("location")).not.toContain("/admin/login")

    const sinCookie = await fetch(`${API}/admin/login`, { redirect: "manual" })
    expect(sinCookie.status).toBe(200)
  })
})
