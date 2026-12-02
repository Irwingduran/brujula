// A4 — Las dos acciones de /admin/agentes exigen ser el dueño. Se prueban con
// la sesión y la base simuladas, porque lo que importa es quién pasa el guard.
import { beforeEach, describe, expect, it, vi } from "vitest"

const sesionActual = vi.fn()
const usuarioEnBase = vi.fn()
const ajustes: Record<string, string> = {}

vi.mock("next-auth", () => ({ getServerSession: () => sesionActual() }))
vi.mock("@/app/api/auth/[...nextauth]/route", () => ({ authOptions: {} }))
vi.mock("@/lib/prisma", () => ({
  prisma: { user: { findUnique: () => usuarioEnBase() } },
}))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    // Lo que hace Next: corta la ejecución lanzando.
    const e = new Error(`REDIRECT:${destino}`)
    ;(e as Error & { destino: string }).destino = destino
    throw e
  },
}))
vi.mock("@/lib/ajustes", () => ({
  VALIDACION_AUTOMATICA: "validacion_automatica",
  PUBLICACION_AUTOMATICA: "publicacion_automatica",
  validacionAutomatica: async () => ajustes["validacion_automatica"] === "1",
  publicacionAutomatica: async () => ajustes["publicacion_automatica"] === "1",
  fijarAjuste: async (clave: string, valor: string) => void (ajustes[clave] = valor),
}))

import { alternarEncargoAction, alternarPublicacionAction } from "@/app/admin/(panel)/agentes/actions"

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
  ajustes["validacion_automatica"] = "0"
  ajustes["publicacion_automatica"] = "0"
})

describe("interruptores de agentes", () => {
  it("sin sesión no cambian nada y mandan al login", async () => {
    sesionActual.mockResolvedValue(null)
    for (const accion of [alternarEncargoAction, alternarPublicacionAction]) {
      expect(await destinoDe(accion)).toBe("/admin/login")
    }
    expect(ajustes).toEqual({ validacion_automatica: "0", publicacion_automatica: "0" })
  })

  it("un admin sin poderes no los mueve; se va al panel", async () => {
    sesionActual.mockResolvedValue({ user: { id: "u1", email: "admin@x", role: "admin" } })
    usuarioEnBase.mockResolvedValue({ active: true, role: "admin" })
    for (const accion of [alternarEncargoAction, alternarPublicacionAction]) {
      expect(await destinoDe(accion)).toBe("/admin")
    }
    expect(ajustes).toEqual({ validacion_automatica: "0", publicacion_automatica: "0" })
  })

  it("el rol que vale es el de la base, no el del token", async () => {
    // Token de cuando era dueño; en la base ya lo degradaron.
    sesionActual.mockResolvedValue({ user: { id: "u1", email: "admin@x", role: "superadmin" } })
    usuarioEnBase.mockResolvedValue({ active: true, role: "admin" })
    expect(await destinoDe(alternarPublicacionAction)).toBe("/admin")
    expect(ajustes["publicacion_automatica"]).toBe("0")
  })

  it("un usuario desactivado tampoco, aunque sea dueño", async () => {
    sesionActual.mockResolvedValue({ user: { id: "u1", email: "admin@x", role: "superadmin" } })
    usuarioEnBase.mockResolvedValue({ active: false, role: "superadmin" })
    // Desde M-1 una cookie revocada pasa primero por el cierre de sesión, que
    // la borra y de ahí manda al login. Antes iba directo al login y la cookie
    // se quedaba puesta, que es lo que provocaba el bucle.
    expect(await destinoDe(alternarEncargoAction)).toBe("/api/sesion/expirada")
    expect(ajustes["validacion_automatica"]).toBe("0")
  })

  it("el dueño sí los mueve", async () => {
    sesionActual.mockResolvedValue({ user: { id: "u1", email: "dueno@x", role: "superadmin" } })
    usuarioEnBase.mockResolvedValue({ active: true, role: "superadmin" })
    expect(await destinoDe(alternarEncargoAction)).toBe("/admin/agentes")
    expect(ajustes["validacion_automatica"]).toBe("1")
    expect(await destinoDe(alternarPublicacionAction)).toBe("/admin/agentes")
    expect(ajustes["publicacion_automatica"]).toBe("1")
  })
})
