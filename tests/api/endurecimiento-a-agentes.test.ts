// A4 — Los interruptores de /admin/agentes cambian cómo opera la máquina para
// todos los clientes (si Estocolmo recibe el encargo solo, y si su resultado se
// publica sin revisión), así que son del dueño. Antes bastaba con tener
// sesión: getServerSession() sin authOptions ni siquiera traía el rol.
import { afterAll, describe, expect, it } from "vitest"
import { base } from "../support/base"
import { ADMIN_BASICO, ADMIN_PRUEBA } from "../support/entorno.mjs"
import { iniciarSesion } from "../support/sesion"
import { PUERTO_API } from "../support/vitest-servidor"

const API = `http://127.0.0.1:${PUERTO_API}`

afterAll(() => base.$disconnect())

const pagina = (cookie: string) =>
  fetch(`${API}/admin/agentes`, { headers: { Cookie: cookie }, redirect: "manual" })

describe("la página de agentes es del dueño", () => {
  it("sin sesión manda al login", async () => {
    const r = await fetch(`${API}/admin/agentes`, { redirect: "manual" })
    expect(r.headers.get("location") ?? "").toContain("/admin/login")
  })

  it("un admin sin poderes se va al panel, y el dueño sí entra", async () => {
    const admin = await iniciarSesion(API, ADMIN_BASICO)
    const r = await pagina(admin)
    expect(r.status).toBeGreaterThanOrEqual(300)
    const destino = r.headers.get("location") ?? ""
    expect(destino).toContain("/admin")
    expect(destino).not.toContain("/admin/agentes")

    const dueno = await iniciarSesion(API, ADMIN_PRUEBA)
    expect((await pagina(dueno)).status).toBe(200)
  })
})
