// SEG-001 — /api/users y /api/services estuvieron abiertas: sin sesión se
// podía listar el equipo, crearse un superadmin y editar el catálogo. Estas
// pruebas fijan el candado para que no se vuelva a abrir.
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { base } from "../support/base"
import { ADMIN_BASICO, ADMIN_PRUEBA } from "../support/entorno.mjs"
import { iniciarSesion } from "../support/sesion"
import { PUERTO_API } from "../support/vitest-servidor"

const API = `http://127.0.0.1:${PUERTO_API}`
const CONTRASENA = "contrasena-de-pruebas-larga"

let superadmin = ""
let admin = ""
let idSuperadmin = ""
let idAdmin = ""

const pedir = (ruta: string, method = "GET", body?: unknown, cookie = "") =>
  fetch(`${API}${ruta}`, {
    method,
    headers: { "Content-Type": "application/json", Cookie: cookie },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })

beforeAll(async () => {
  superadmin = await iniciarSesion(API, ADMIN_PRUEBA)
  admin = await iniciarSesion(API, ADMIN_BASICO)
  idSuperadmin = (await base.user.findUniqueOrThrow({ where: { email: ADMIN_PRUEBA.email } })).id
  idAdmin = (await base.user.findUniqueOrThrow({ where: { email: ADMIN_BASICO.email } })).id
})

afterAll(async () => {
  // No dejar usuarios inventados para los archivos de prueba que siguen.
  await base.user.deleteMany({ where: { email: { contains: "seg001" } } })
  await base.$disconnect()
})

describe("usuarios: nadie entra sin sesión", () => {
  it("responde 401 en listado, detalle y escrituras", async () => {
    const casos: [string, string, unknown?][] = [
      ["/api/users", "GET"],
      ["/api/users", "POST", { name: "Intruso", email: "intruso@example.com", password: CONTRASENA, role: "superadmin" }],
      [`/api/users/${idAdmin}`, "GET"],
      [`/api/users/${idAdmin}`, "PUT", { name: "Secuestrado" }],
      [`/api/users/${idAdmin}`, "DELETE"],
    ]
    for (const [ruta, method, body] of casos) {
      expect((await pedir(ruta, method, body)).status, `${method} ${ruta}`).toBe(401)
    }
    // Y el intento de crearse un superadmin no dejó rastro.
    expect(await base.user.findUnique({ where: { email: "intruso@example.com" } })).toBeNull()
  })
})

describe("usuarios: un admin no se asciende solo", () => {
  it("ve el equipo pero no puede crear usuarios", async () => {
    expect((await pedir("/api/users", "GET", undefined, admin)).status).toBe(200)
    const r = await pedir(
      "/api/users",
      "POST",
      { name: "Nuevo seg001", email: "nuevo-seg001@example.com", password: CONTRASENA },
      admin,
    )
    expect(r.status).toBe(403)
    expect(await base.user.findUnique({ where: { email: "nuevo-seg001@example.com" } })).toBeNull()
  })

  it("no puede darse el rol de superadmin", async () => {
    const r = await pedir(`/api/users/${idAdmin}`, "PUT", { role: "superadmin" }, admin)
    expect(r.status).toBe(403)
    expect((await base.user.findUniqueOrThrow({ where: { id: idAdmin } })).role).toBe("admin")
  })

  it("no puede desactivar ni editar a alguien más, ni borrar", async () => {
    expect((await pedir(`/api/users/${idAdmin}`, "PUT", { active: false }, admin)).status).toBe(403)
    expect((await pedir(`/api/users/${idSuperadmin}`, "PUT", { name: "Ajeno" }, admin)).status).toBe(403)
    expect((await pedir(`/api/users/${idAdmin}`, "DELETE", undefined, admin)).status).toBe(403)
  })

  it("sí puede cambiar su propio nombre y su contraseña", async () => {
    const r = await pedir(
      `/api/users/${idAdmin}`,
      "PUT",
      // La misma contraseña de siembra, para no romper los inicios de sesión
      // que siguen. `password_actual` lo exige el servidor desde el
      // endurecimiento A6: cambiarse la contraseña propia obliga a saber la
      // que está puesta, para que una sesión robada no baste.
      { name: "Admin sin poderes", password: ADMIN_BASICO.password, password_actual: ADMIN_BASICO.password },
      admin,
    )
    expect(r.status, await r.clone().text()).toBe(200)
    expect(await r.json()).not.toHaveProperty("password_hash")
  })

  it("con el cuerpo completo del formulario pasa, porque nada cambia de verdad", async () => {
    // components/admin/user-form-modal.tsx manda siempre { name, email, role,
    // active }. Reenviar los valores actuales no es un cambio de rol.
    const r = await pedir(
      `/api/users/${idAdmin}`,
      "PUT",
      { name: "Admin sin poderes", email: ADMIN_BASICO.email, role: "admin", active: true },
      admin,
    )
    expect(r.status, await r.clone().text()).toBe(200)
  })

  it("pero cambiar el valor sí se rechaza, aunque venga en el mismo cuerpo completo", async () => {
    const r = await pedir(
      `/api/users/${idAdmin}`,
      "PUT",
      { name: "Admin sin poderes", email: ADMIN_BASICO.email, role: "superadmin", active: true },
      admin,
    )
    expect(r.status).toBe(403)
    expect((await base.user.findUniqueOrThrow({ where: { id: idAdmin } })).role).toBe("admin")
  })
})

describe("usuarios: validación del cuerpo", () => {
  it("rechaza rol inventado, email inválido, contraseña corta y campos desconocidos", async () => {
    const cuerpos = [
      { name: "X", email: "x-seg001@example.com", password: CONTRASENA, role: "dueno_absoluto" },
      { name: "X", email: "no-es-email", password: CONTRASENA },
      { name: "X", email: "x-seg001@example.com", password: "corta" },
      { name: "X", email: "x-seg001@example.com", password: CONTRASENA, password_hash: "inyectado" },
    ]
    for (const cuerpo of cuerpos) {
      expect((await pedir("/api/users", "POST", cuerpo, superadmin)).status, JSON.stringify(cuerpo)).toBe(400)
    }
  })
})

describe("usuarios: la instalación no se queda sin dueño", () => {
  it("no deja quitar el rol, desactivar ni borrar al último superadmin", async () => {
    expect(await base.user.count({ where: { role: "superadmin", active: true } })).toBe(1)
    for (const [method, body] of [
      ["PUT", { role: "admin" }],
      ["PUT", { active: false }],
      ["DELETE", undefined],
    ] as [string, unknown?][]) {
      const r = await pedir(`/api/users/${idSuperadmin}`, method, body, superadmin)
      expect(r.status, `${method} ${JSON.stringify(body)}`).toBe(409)
    }
    const sigue = await base.user.findUniqueOrThrow({ where: { id: idSuperadmin } })
    expect(sigue.role).toBe("superadmin")
    expect(sigue.active).toBe(true)
  })

  it("con otro superadmin activo sí deja degradar al primero", async () => {
    const creado = await pedir(
      "/api/users",
      "POST",
      { name: "Relevo seg001", email: "relevo-seg001@example.com", password: CONTRASENA, role: "superadmin" },
      superadmin,
    )
    expect(creado.status, await creado.clone().text()).toBe(201)
    const { id } = await creado.json()
    expect((await pedir(`/api/users/${idSuperadmin}`, "PUT", { role: "admin" }, superadmin)).status).toBe(200)
    // Dejar la base como estaba para los archivos de prueba que siguen.
    await base.user.update({ where: { id: idSuperadmin }, data: { role: "superadmin" } })
    await base.user.delete({ where: { id } })
  })
})

describe("servicios: el catálogo pide sesión en todos los métodos", () => {
  it("responde 401 sin sesión, incluido el GET", async () => {
    const servicio = await base.service.findFirstOrThrow()
    const casos: [string, string, unknown?][] = [
      ["/api/services", "GET"],
      ["/api/services", "POST", { name: "Servicio intruso" }],
      [`/api/services/${servicio.id}`, "GET"],
      [`/api/services/${servicio.id}`, "PUT", { name: "Secuestrado" }],
      [`/api/services/${servicio.id}`, "DELETE"],
    ]
    for (const [ruta, method, body] of casos) {
      expect((await pedir(ruta, method, body)).status, `${method} ${ruta}`).toBe(401)
    }
    expect(await base.service.findUnique({ where: { id: servicio.id } })).not.toBeNull()
  })

  it("con sesión de admin el listado responde", async () => {
    expect((await pedir("/api/services", "GET", undefined, admin)).status).toBe(200)
  })
})
