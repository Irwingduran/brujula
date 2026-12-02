// PR A — Lo que se endureció, verificado contra el servidor real:
// revocación de sesión, panel que no se dibuja sin sesión, track sin datos
// personales, contraseña propia y el candado del último superadmin bajo
// concurrencia.
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { hash } from "bcryptjs"
import { base } from "../support/base"
import { ADMIN_BASICO, ADMIN_PRUEBA } from "../support/entorno.mjs"
import { iniciarSesion } from "../support/sesion"
import { PUERTO_API } from "../support/vitest-servidor"

const API = `http://127.0.0.1:${PUERTO_API}`
const CONTRASENA = "contrasena-de-pruebas-larga"

const pedir = (ruta: string, method = "GET", body?: unknown, cookie = "") =>
  fetch(`${API}${ruta}`, {
    method,
    headers: { "Content-Type": "application/json", Cookie: cookie },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })

async function usuario(role: "admin" | "superadmin", extra: Record<string, unknown> = {}) {
  const email = `a-${randomUUID()}@pruebas.local`
  const creado = await base.user.create({
    data: {
      name: "Usuario de prueba A",
      email,
      password_hash: await hash(CONTRASENA, 4),
      role,
      active: true,
      ...extra,
    },
  })
  return { ...creado, password: CONTRASENA }
}

afterAll(async () => {
  await base.user.deleteMany({ where: { email: { contains: "@pruebas.local" }, NOT: { email: { in: [ADMIN_PRUEBA.email, ADMIN_BASICO.email] } } } })
  await base.$disconnect()
})

describe("A5 · la sesión se revoca en la siguiente petición", () => {
  it("un usuario desactivado deja de entrar con la misma cookie", async () => {
    const u = await usuario("admin")
    const cookie = await iniciarSesion(API, { email: u.email, password: u.password })
    expect((await pedir("/api/users", "GET", undefined, cookie)).status).toBe(200)

    await base.user.update({ where: { id: u.id }, data: { active: false } })
    // El token sigue siendo válido y dura horas; lo que cambió es que el guard
    // ahora mira la base.
    expect((await pedir("/api/users", "GET", undefined, cookie)).status).toBe(401)
  })

  it("un superadmin degradado pierde los permisos de dueño con la misma cookie", async () => {
    const u = await usuario("superadmin")
    const cookie = await iniciarSesion(API, { email: u.email, password: u.password })
    const alta = { name: "Nuevo", email: `nuevo-${randomUUID()}@pruebas.local`, password: CONTRASENA }
    expect((await pedir("/api/users", "POST", alta, cookie)).status).toBe(201)

    await base.user.update({ where: { id: u.id }, data: { role: "admin" } })
    const r = await pedir("/api/users", "POST", { ...alta, email: `otro-${randomUUID()}@pruebas.local` }, cookie)
    expect(r.status).toBe(403)
  })

  it("un usuario borrado deja de entrar", async () => {
    const u = await usuario("admin")
    const cookie = await iniciarSesion(API, { email: u.email, password: u.password })
    await base.user.delete({ where: { id: u.id } })
    expect((await pedir("/api/users", "GET", undefined, cookie)).status).toBe(401)
  })
})

describe("A2 · el panel no se dibuja sin sesión", () => {
  it("las páginas mandan al login y no devuelven su contenido", async () => {
    for (const ruta of ["/admin", "/admin/leads", "/admin/usuarios", "/admin/agentes", "/admin/visitas"]) {
      const r = await fetch(`${API}${ruta}`, { redirect: "manual" })
      const aLogin = r.status >= 300 && r.status < 400 && (r.headers.get("location") ?? "").includes("/admin/login")
      if (!aLogin) {
        // Si no redirige, al menos no puede traer el cascarón del panel.
        expect(r.status, `${ruta} respondió ${r.status}`).toBeGreaterThanOrEqual(300)
      }
      expect(aLogin, `${ruta} debería mandar al login`).toBe(true)
    }
  })

  it("/admin/login sí se ve sin sesión", async () => {
    const r = await fetch(`${API}/admin/login`, { redirect: "manual" })
    expect(r.status).toBe(200)
    expect(await r.text()).toContain("form")
  })

  it("con sesión, el panel responde", async () => {
    const cookie = await iniciarSesion(API, ADMIN_PRUEBA)
    const r = await fetch(`${API}/admin/leads`, { headers: { Cookie: cookie }, redirect: "manual" })
    expect(r.status).toBe(200)
  })
})

describe("A6 · track ya no devuelve el lead", () => {
  it("responde exactamente { ok: true }", async () => {
    const lead = await base.lead.create({
      data: {
        nombre: "Rosa",
        email: `track-${randomUUID()}@example.com`,
        telefono: "8112345678",
        industria: "servicios",
        tamano_empresa: "2_5",
        dolores_principales: ["ventas"],
        herramientas_actuales: ["whatsapp"],
        presupuesto: "no_se",
        urgencia: "explorando",
      },
    })
    const r = await pedir(`/api/leads/${lead.id}/track`, "POST", { evento: "visita_propuesta" })
    expect(r.status).toBe(200)
    const cuerpo = await r.json()
    expect(cuerpo).toEqual({ ok: true })
    // Lo que importa: nada del lead sale por aquí.
    const texto = JSON.stringify(cuerpo)
    expect(texto).not.toContain("@example.com")
    expect(texto).not.toContain("8112345678")
    expect(texto).not.toContain("Rosa")
  })

  it("con un lead inexistente responde 404", async () => {
    expect((await pedir("/api/leads/no-existe/track", "POST", { evento: "visita_propuesta" })).status).toBe(404)
  })
})

describe("A6 · el cron compara su secreto sin filtrar", () => {
  it("acepta el correcto y rechaza el resto", async () => {
    const con = (authorization?: string) =>
      fetch(`${API}/api/cron/purge-wizard-sessions`, { headers: authorization ? { Authorization: authorization } : {} })
    expect((await con("Bearer cron-de-pruebas")).status).toBe(200)
    expect((await con("Bearer cron-de-prueba")).status).toBe(401)
    expect((await con("Bearer cron-de-pruebas-mucho-mas-largo")).status).toBe(401)
    expect((await con()).status).toBe(401)
  })
})

describe("A6 · cambiar la contraseña propia exige la actual", () => {
  it("sin password_actual 400, con una incorrecta 403, con la correcta 200", async () => {
    const u = await usuario("admin")
    const cookie = await iniciarSesion(API, { email: u.email, password: u.password })

    expect((await pedir(`/api/users/${u.id}`, "PUT", { password: "nueva-contrasena-larga" }, cookie)).status).toBe(400)
    expect((await pedir(`/api/users/${u.id}`, "PUT", { password: "nueva-contrasena-larga", password_actual: "la-que-no-es" }, cookie)).status).toBe(403)

    const ok = await pedir(`/api/users/${u.id}`, "PUT", { password: "nueva-contrasena-larga", password_actual: CONTRASENA }, cookie)
    expect(ok.status, await ok.clone().text()).toBe(200)
    // Y la nueva sirve para entrar.
    await iniciarSesion(API, { email: u.email, password: "nueva-contrasena-larga" })
  })

  it("un superadmin cambia la de alguien más sin saber la actual", async () => {
    const otro = await usuario("admin")
    const cookie = await iniciarSesion(API, ADMIN_PRUEBA)
    const r = await pedir(`/api/users/${otro.id}`, "PUT", { password: "contrasena-impuesta-larga" }, cookie)
    expect(r.status, await r.clone().text()).toBe(200)
  })

  it("una contraseña de 11 caracteres se rechaza", async () => {
    const u = await usuario("admin")
    const cookie = await iniciarSesion(API, { email: u.email, password: u.password })
    const r = await pedir(`/api/users/${u.id}`, "PUT", { password: "a".repeat(11), password_actual: CONTRASENA }, cookie)
    expect(r.status).toBe(400)
  })
})

describe("A6 · el último superadmin aguanta dos degradaciones a la vez", () => {
  beforeEach(async () => {
    // Deja exactamente dos superadmins activos: el de siembra y uno nuevo.
    await base.user.updateMany({
      where: { role: "superadmin", active: true, NOT: { email: ADMIN_PRUEBA.email } },
      data: { role: "admin" },
    })
  })

  it("una pasa y la otra recibe 409; nunca quedan cero", async () => {
    const segundo = await usuario("superadmin")
    const cookie = await iniciarSesion(API, ADMIN_PRUEBA)
    const primero = await base.user.findUniqueOrThrow({ where: { email: ADMIN_PRUEBA.email } })
    expect(await base.user.count({ where: { role: "superadmin", active: true } })).toBe(2)

    const [a, b] = await Promise.all([
      pedir(`/api/users/${primero.id}`, "PUT", { role: "admin" }, cookie),
      pedir(`/api/users/${segundo.id}`, "PUT", { role: "admin" }, cookie),
    ])

    const codigos = [a.status, b.status].sort()
    // Si las dos pasaran, la instalación se quedaría sin dueño.
    expect(await base.user.count({ where: { role: "superadmin", active: true } })).toBeGreaterThanOrEqual(1)
    expect(codigos).toEqual([200, 409])

    // Dejar la base como estaba para los archivos que siguen.
    await base.user.update({ where: { id: primero.id }, data: { role: "superadmin", active: true } })
  })
})

describe("M-3 · el chequeo de salud es del dueño y solo dice booleanos", () => {
  it("sin sesión 401, admin 403, superadmin 200 con puros booleanos", async () => {
    expect((await pedir("/api/admin/salud")).status).toBe(401)

    const admin = await iniciarSesion(API, ADMIN_BASICO)
    expect((await pedir("/api/admin/salud", "GET", undefined, admin)).status).toBe(403)

    const dueno = await iniciarSesion(API, ADMIN_PRUEBA)
    const r = await pedir("/api/admin/salud", "GET", undefined, dueno)
    expect(r.status).toBe(200)
    expect(r.headers.get("cache-control")).toContain("no-store")

    const cuerpo = await r.json()
    expect(Object.keys(cuerpo).sort()).toEqual([
      "cronSecret",
      "loginSinRedisPermitido",
      "nextauthSecret",
      "upstash",
    ])
    for (const valor of Object.values(cuerpo)) expect(typeof valor).toBe("boolean")
    // El servidor de pruebas corre con un CRON_SECRET conocido: que no se filtre.
    expect(JSON.stringify(cuerpo)).not.toContain("cron-de-pruebas")
  })
})
