// B-5 — bcrypt cuesta ~250 ms. Si corre DENTRO de la transacción serializable,
// un conflicto de serialización (P2034) la hace repetir entera: se vuelve a
// hashear, se alarga la ventana de conflicto y se acerca el tope de 5 s que
// Prisma pone a las transacciones interactivas.
import { beforeEach, describe, expect, it, vi } from "vitest"

const hashear = vi.fn()
const comparar = vi.fn()
const transaccion = vi.fn()
const buscarUsuario = vi.fn()
const actualizarUsuario = vi.fn()
const contarUsuarios = vi.fn()

vi.mock("bcryptjs", () => ({
  hash: (...a: unknown[]) => hashear(...a),
  compare: (...a: unknown[]) => comparar(...a),
}))
vi.mock("@/lib/prisma", () => ({
  prisma: { $transaction: (...a: unknown[]) => transaccion(...a) },
}))
vi.mock("@/lib/auth/require-admin", () => ({
  requireAdmin: async () => null,
  requireSuperadmin: async () => null,
  obtenerSesionAdmin: async () => ({ id: "u1", email: "rosa@x", role: "admin" }),
}))

import { PUT } from "@/app/api/users/[id]/route"

const GUARDADO = {
  id: "u1",
  name: "Rosa",
  email: "rosa@x",
  role: "admin",
  active: true,
  password_hash: "hash-viejo",
}

/** Un cliente de transacción de mentiras, con lo que usa la ruta. */
const tx = {
  user: {
    findUnique: (...a: unknown[]) => buscarUsuario(...a),
    update: (...a: unknown[]) => actualizarUsuario(...a),
    count: (...a: unknown[]) => contarUsuarios(...a),
    delete: vi.fn(),
  },
}

const pedir = (cuerpo: unknown) =>
  PUT(
    new Request("http://x/api/users/u1", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo),
    }),
    { params: Promise.resolve({ id: "u1" }) },
  )

beforeEach(() => {
  for (const m of [hashear, comparar, transaccion, buscarUsuario, actualizarUsuario, contarUsuarios]) m.mockReset()
  hashear.mockResolvedValue("hash-nuevo")
  comparar.mockResolvedValue(true)
  buscarUsuario.mockResolvedValue(GUARDADO)
  actualizarUsuario.mockResolvedValue({ ...GUARDADO, password_hash: undefined })
  contarUsuarios.mockResolvedValue(2)
})

describe("un reintento por serialización no repite bcrypt", () => {
  it("hash y compare corren una sola vez aunque la transacción se repita", async () => {
    // La primera vuelta falla como lo haría Postgres ante un conflicto.
    let vueltas = 0
    transaccion.mockImplementation(async (trabajo: (c: unknown) => Promise<unknown>) => {
      vueltas++
      if (vueltas === 1) {
        await trabajo(tx)
        const error = Object.assign(new Error("write conflict"), { code: "P2034", clientVersion: "x" })
        Object.setPrototypeOf(error, (await import("@prisma/client")).Prisma.PrismaClientKnownRequestError.prototype)
        throw error
      }
      return trabajo(tx)
    })

    const r = await pedir({ password: "contrasena-nueva-larga", password_actual: "la-de-ahora" })
    expect(r.status, await r.clone().text()).toBe(200)
    expect(vueltas).toBe(2)
    // Lo que importa: el trabajo caro no se repitió.
    expect(hashear).toHaveBeenCalledTimes(1)
    expect(comparar).toHaveBeenCalledTimes(1)
  })

  it("sin cambio de contraseña no se llama a bcrypt", async () => {
    transaccion.mockImplementation(async (trabajo: (c: unknown) => Promise<unknown>) => trabajo(tx))
    expect((await pedir({ name: "Rosa María" })).status).toBe(200)
    expect(hashear).not.toHaveBeenCalled()
    expect(comparar).not.toHaveBeenCalled()
  })

  it("la contraseña actual equivocada sigue dando 403", async () => {
    transaccion.mockImplementation(async (trabajo: (c: unknown) => Promise<unknown>) => trabajo(tx))
    comparar.mockResolvedValue(false)
    const r = await pedir({ password: "contrasena-nueva-larga", password_actual: "la-que-no-es" })
    expect(r.status).toBe(403)
  })

  it("sin contraseña actual sigue dando 400", async () => {
    transaccion.mockImplementation(async (trabajo: (c: unknown) => Promise<unknown>) => trabajo(tx))
    const r = await pedir({ password: "contrasena-nueva-larga" })
    expect(r.status).toBe(400)
  })
})
