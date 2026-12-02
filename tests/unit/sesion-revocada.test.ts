// M-1 — Tres estados de sesión, y el cierre limpio de una cookie revocada.
// Antes había dos («sirve» o «no sirve») y eso dejaba a los usuarios
// desactivados rebotando entre el panel y el login.
import { beforeEach, describe, expect, it, vi } from "vitest"

const sesionActual = vi.fn()
const usuarioEnBase = vi.fn()

vi.mock("next-auth", () => ({ getServerSession: () => sesionActual() }))
vi.mock("@/app/api/auth/[...nextauth]/route", () => ({ authOptions: {} }))
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: () => usuarioEnBase() } } }))
vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    const e = new Error(`REDIRECT:${destino}`)
    ;(e as Error & { destino: string }).destino = destino
    throw e
  },
}))

import {
  estadoSesionAdmin,
  exigirSesionAdmin,
  exigirSuperadmin,
  obtenerSesionAdminVigente,
  requireAdmin,
  requireSuperadmin,
} from "@/lib/auth/require-admin"
import { GET as sesionExpirada } from "@/app/api/sesion/expirada/route"

const destinoDe = async (accion: () => Promise<unknown>) => {
  try {
    await accion()
    return null
  } catch (e) {
    return (e as Error & { destino?: string }).destino ?? null
  }
}

beforeEach(() => {
  sesionActual.mockReset()
  usuarioEnBase.mockReset()
})

const conSesion = (role = "admin") =>
  sesionActual.mockResolvedValue({ user: { id: "u1", email: "rosa@ejemplo.mx", role } })

describe("estadoSesionAdmin", () => {
  it("sin cookie es sin_sesion, y no consulta la base", async () => {
    sesionActual.mockResolvedValue(null)
    expect(await estadoSesionAdmin()).toEqual({ tipo: "sin_sesion" })
    expect(usuarioEnBase).not.toHaveBeenCalled()
  })

  it("con cookie de un usuario desactivado es revocada", async () => {
    conSesion()
    usuarioEnBase.mockResolvedValue({ active: false, role: "admin" })
    expect(await estadoSesionAdmin()).toEqual({ tipo: "revocada" })
  })

  it("con cookie de un usuario que ya no existe es revocada", async () => {
    conSesion()
    usuarioEnBase.mockResolvedValue(null)
    expect(await estadoSesionAdmin()).toEqual({ tipo: "revocada" })
  })

  it("vigente trae el rol de la base, no el del token", async () => {
    conSesion("superadmin") // el token dice dueño…
    usuarioEnBase.mockResolvedValue({ active: true, role: "admin" }) // …la base, no
    expect(await estadoSesionAdmin()).toEqual({
      tipo: "vigente",
      sesion: { id: "u1", email: "rosa@ejemplo.mx", role: "admin" },
    })
  })
})

describe("a dónde manda cada estado", () => {
  it("sin sesión, al login; revocada, al cierre de sesión", async () => {
    sesionActual.mockResolvedValue(null)
    expect(await destinoDe(exigirSesionAdmin)).toBe("/admin/login")

    conSesion()
    usuarioEnBase.mockResolvedValue({ active: false, role: "admin" })
    // Lo que rompe el bucle: primero se borra la cookie.
    expect(await destinoDe(exigirSesionAdmin)).toBe("/api/sesion/expirada")
  })

  it("exigirSuperadmin hereda el cierre, y devuelve al panel a un admin", async () => {
    conSesion()
    usuarioEnBase.mockResolvedValue({ active: false, role: "superadmin" })
    expect(await destinoDe(exigirSuperadmin)).toBe("/api/sesion/expirada")

    usuarioEnBase.mockResolvedValue({ active: true, role: "admin" })
    expect(await destinoDe(exigirSuperadmin)).toBe("/admin")
  })

  it("las rutas de API siguen respondiendo 401 y 403, no redirecciones", async () => {
    sesionActual.mockResolvedValue(null)
    expect((await requireAdmin())?.status).toBe(401)

    conSesion()
    usuarioEnBase.mockResolvedValue({ active: false, role: "superadmin" })
    expect((await requireAdmin())?.status).toBe(401)
    expect((await requireSuperadmin())?.status).toBe(401)

    usuarioEnBase.mockResolvedValue({ active: true, role: "admin" })
    expect(await requireAdmin()).toBeNull()
    expect((await requireSuperadmin())?.status).toBe(403)
  })

  it("obtenerSesionAdminVigente sigue devolviendo null o la sesión", async () => {
    sesionActual.mockResolvedValue(null)
    expect(await obtenerSesionAdminVigente()).toBeNull()
    conSesion()
    usuarioEnBase.mockResolvedValue({ active: true, role: "admin" })
    expect(await obtenerSesionAdminVigente()).toMatchObject({ id: "u1", role: "admin" })
  })
})

describe("GET /api/sesion/expirada", () => {
  it("manda al login con su aviso, borra la cookie y no se cachea", async () => {
    const r = await sesionExpirada(new Request("http://127.0.0.1:3000/api/sesion/expirada"))
    expect(r.status).toBe(303)
    expect(r.headers.get("location")).toContain("/admin/login?motivo=sesion-revocada")
    expect(r.headers.get("cache-control")).toContain("no-store")

    const galletas = r.headers.getSetCookie().join("\n")
    // Los dos nombres y sus fragmentos: NextAuth parte los JWT grandes.
    for (const nombre of [
      "next-auth.session-token",
      "next-auth.session-token.0",
      "next-auth.session-token.4",
      "__Secure-next-auth.session-token",
      "__Secure-next-auth.session-token.0",
    ]) {
      expect(galletas, nombre).toContain(`${nombre}=`)
    }
    expect(galletas).toContain("Max-Age=0")
    expect(galletas).toContain("HttpOnly")
    // Solo las __Secure- se marcan Secure; si no, el navegador no las borraría.
    const lineaSecure = r.headers.getSetCookie().find((c) => c.startsWith("__Secure-next-auth.session-token="))
    expect(lineaSecure).toContain("Secure")
  })
})
