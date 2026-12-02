// A3 — El flujo completo de authorize() con el limitador y la base simulados.
// La función pura ya se prueba en login-limite.test.ts; aquí se verifica que
// lo que decide de verdad llegue al login: que negar se convierta en un error
// RATE_LIMITED, que producción sin almacén cierre la puerta, y que entrar bien
// olvide los fallos previos.
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"
import { hash } from "bcryptjs"

const porIp = vi.fn()
const porEmail = vi.fn()
const hayAlmacen = vi.fn()
const reinicio = vi.fn()
const buscarUsuario = vi.fn()
const actualizarUsuario = vi.fn()

vi.mock("@/lib/rate-limit", () => ({
  limitAdminLogin: (...a: unknown[]) => porIp(...a),
  limitAdminLoginPorEmail: (...a: unknown[]) => porEmail(...a),
  hayAlmacenDeLimites: () => hayAlmacen(),
  reiniciarLoginPorEmail: (...a: unknown[]) => reinicio(...a),
}))
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: (...a: unknown[]) => buscarUsuario(...a),
      update: (...a: unknown[]) => actualizarUsuario(...a),
    },
  },
}))

import { authOptions } from "@/app/api/auth/[...nextauth]/route"

type Autorizar = (
  credenciales: Record<string, string> | undefined,
  req: unknown,
) => Promise<unknown>

// En next-auth v4, CredentialsProvider envuelve lo que le pasas: el
// `authorize` de arriba es el del envoltorio (devuelve null) y el nuestro
// queda en `options.authorize`.
const proveedor = authOptions.providers[0] as unknown as { options: { authorize: Autorizar } }
const autorizar = (email = "rosa@ejemplo.mx", password = "contrasena-correcta") =>
  proveedor.options.authorize({ email, password }, { headers: { "x-forwarded-for": "203.0.113.7, 10.0.0.1" } })

const CON_CUPO = { success: true, limit: 10, remaining: 9, reset: 0 }
const SIN_CUPO = { success: false, limit: 10, remaining: 0, reset: 0 }

// Para simular producción basta VERCEL_ENV: esProduccion() mira las dos, y
// NODE_ENV es de solo lectura en los tipos de Node.
const vercel = process.env.VERCEL_ENV
function fijarProduccion(si: boolean) {
  if (si) process.env.VERCEL_ENV = "production"
  else delete process.env.VERCEL_ENV
}

beforeEach(async () => {
  for (const m of [porIp, porEmail, hayAlmacen, reinicio, buscarUsuario, actualizarUsuario]) m.mockReset()
  hayAlmacen.mockReturnValue(true)
  porIp.mockResolvedValue(CON_CUPO)
  porEmail.mockResolvedValue(CON_CUPO)
  reinicio.mockResolvedValue(undefined)
  actualizarUsuario.mockResolvedValue({})
  buscarUsuario.mockResolvedValue({
    id: "u1",
    email: "rosa@ejemplo.mx",
    name: "Rosa",
    role: "admin",
    active: true,
    password_hash: await hash("contrasena-correcta", 4),
  })
  fijarProduccion(false)
})

afterAll(() => {
  if (vercel === undefined) delete process.env.VERCEL_ENV
  else process.env.VERCEL_ENV = vercel
})

describe("authorize() con el freno puesto", () => {
  it("con cupo y contraseña correcta devuelve al usuario y olvida los fallos", async () => {
    const usuario = await autorizar()
    expect(usuario).toMatchObject({ id: "u1", email: "rosa@ejemplo.mx", role: "admin" })
    // El contador del correo se reinicia: quien falló cuatro veces y entró a la
    // quinta no queda penalizado.
    expect(reinicio).toHaveBeenCalledTimes(1)
    expect(actualizarUsuario).toHaveBeenCalledTimes(1)
  })

  it("el límite por IP niega antes de tocar la base", async () => {
    porIp.mockResolvedValue(SIN_CUPO)
    await expect(autorizar()).rejects.toThrow("RATE_LIMITED")
    expect(buscarUsuario).not.toHaveBeenCalled()
  })

  it("el límite por cuenta niega aunque la IP tenga cupo", async () => {
    porEmail.mockResolvedValue(SIN_CUPO)
    await expect(autorizar()).rejects.toThrow("RATE_LIMITED")
    expect(buscarUsuario).not.toHaveBeenCalled()
  })

  it("la llave del correo va hasheada, nunca en claro", async () => {
    await autorizar()
    const llave = porEmail.mock.calls[0][0] as string
    expect(llave).toMatch(/^[0-9a-f]{64}$/)
    expect(llave).not.toContain("rosa")
  })

  it("toma la primera IP de x-forwarded-for", async () => {
    await autorizar()
    expect(porIp).toHaveBeenCalledWith("203.0.113.7")
  })

  it("en producción sin almacén de límites cierra la puerta", async () => {
    fijarProduccion(true)
    hayAlmacen.mockReturnValue(false)
    await expect(autorizar()).rejects.toThrow("RATE_LIMIT_NO_CONFIGURADO")
    expect(buscarUsuario).not.toHaveBeenCalled()
  })

  it("con la salida de emergencia, producción sin almacén deja entrar", async () => {
    fijarProduccion(true)
    hayAlmacen.mockReturnValue(false)
    process.env.ADMIN_LOGIN_SIN_REDIS = "permitir"
    try {
      expect(await autorizar()).toMatchObject({ id: "u1" })
    } finally {
      delete process.env.ADMIN_LOGIN_SIN_REDIS
    }
  })

  it("fuera de producción sin almacén deja entrar (desarrollo y pruebas)", async () => {
    hayAlmacen.mockReturnValue(false)
    expect(await autorizar()).toMatchObject({ id: "u1" })
  })

  it("si el limitador truena, se deja pasar en vez de dejar fuera al dueño", async () => {
    porIp.mockRejectedValue(new Error("Upstash no responde"))
    porEmail.mockRejectedValue(new Error("Upstash no responde"))
    expect(await autorizar()).toMatchObject({ id: "u1" })
  })

  it("una contraseña incorrecta no entra y no reinicia el contador", async () => {
    expect(await autorizar("rosa@ejemplo.mx", "la-que-no-es")).toBeNull()
    expect(reinicio).not.toHaveBeenCalled()
  })

  it("un usuario desactivado no entra", async () => {
    buscarUsuario.mockResolvedValue({
      id: "u1",
      email: "rosa@ejemplo.mx",
      name: "Rosa",
      role: "admin",
      active: false,
      password_hash: await hash("contrasena-correcta", 4),
    })
    expect(await autorizar()).toBeNull()
  })
})
