// M-2 — El flujo completo de authorize() con los cupos simulados.
//
// Lo que se verifica aquí es la política, que es donde estaba el problema: un
// cupo global por correo frena adivinar contraseñas, pero deja que cualquiera
// deje al dueño fuera de su panel a voluntad. Ahora son dos niveles, y un
// intento solo cuesta cupo si falla.
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"
import { hash } from "bcryptjs"

const porIp = vi.fn()
const puedeIntentar = vi.fn()
const registrarFallo = vi.fn()
const registrarExito = vi.fn()
const ipConocida = vi.fn()
const hayAlmacen = vi.fn()
const buscarUsuario = vi.fn()
const actualizarUsuario = vi.fn()

vi.mock("@/lib/rate-limit", () => ({
  CUPOS_LOGIN: {
    porIpPorMinuto: 10,
    fallosPorCorreoIp: 5,
    fallosPorCorreoPorHora: 20,
    diasDeIpConocida: 30,
  },
  limitAdminLogin: (...a: unknown[]) => porIp(...a),
  puedeIntentarLogin: (...a: unknown[]) => puedeIntentar(...a),
  registrarFalloLogin: (...a: unknown[]) => registrarFallo(...a),
  registrarLoginExitoso: (...a: unknown[]) => registrarExito(...a),
  esIpConocida: (...a: unknown[]) => ipConocida(...a),
  hayAlmacenDeLimites: () => hayAlmacen(),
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

type Autorizar = (credenciales: Record<string, string> | undefined, req: unknown) => Promise<unknown>
// En next-auth v4 el `authorize` de arriba del provider es el del envoltorio y
// devuelve null; el nuestro vive en `options.authorize`.
const proveedor = authOptions.providers[0] as unknown as { options: { authorize: Autorizar } }

const EMAIL = "rosa@ejemplo.mx"
const IP_HABITUAL = "203.0.113.7"
const autorizar = ({ email = EMAIL, password = "contrasena-correcta", ip = IP_HABITUAL } = {}) =>
  proveedor.options.authorize({ email, password }, { headers: { "x-forwarded-for": `${ip}, 10.0.0.1` } })

const CON_CUPO = { success: true, limit: 10, remaining: 9, reset: 0 }
const SIN_CUPO = { success: false, limit: 10, remaining: 0, reset: 0 }

const vercel = process.env.VERCEL_ENV
const fijarProduccion = (si: boolean) => {
  if (si) process.env.VERCEL_ENV = "production"
  else delete process.env.VERCEL_ENV
}

beforeEach(async () => {
  for (const m of [porIp, puedeIntentar, registrarFallo, registrarExito, ipConocida, hayAlmacen, buscarUsuario, actualizarUsuario]) {
    m.mockReset()
  }
  hayAlmacen.mockReturnValue(true)
  porIp.mockResolvedValue(CON_CUPO)
  puedeIntentar.mockResolvedValue({ permitido: true, motivo: null })
  ipConocida.mockResolvedValue(false)
  registrarFallo.mockResolvedValue(undefined)
  registrarExito.mockResolvedValue(undefined)
  actualizarUsuario.mockResolvedValue({})
  buscarUsuario.mockResolvedValue({
    id: "u1",
    email: EMAIL,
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

describe("entrar bien no cuesta cupo", () => {
  it("devuelve el usuario, no registra fallo y marca la IP como conocida", async () => {
    expect(await autorizar()).toMatchObject({ id: "u1", email: EMAIL, role: "admin" })
    expect(registrarFallo).not.toHaveBeenCalled()
    expect(registrarExito).toHaveBeenCalledTimes(1)
    expect(actualizarUsuario).toHaveBeenCalledTimes(1)
  })
})

describe("el cupo por IP corta primero", () => {
  it("niega sin tocar la base ni los cupos de la cuenta", async () => {
    porIp.mockResolvedValue(SIN_CUPO)
    await expect(autorizar()).rejects.toThrow("RATE_LIMITED")
    expect(buscarUsuario).not.toHaveBeenCalled()
    // Lo que la IP ya rechazó no debe gastar cupo de la cuenta.
    expect(puedeIntentar).not.toHaveBeenCalled()
    expect(ipConocida).not.toHaveBeenCalled()
    expect(registrarFallo).not.toHaveBeenCalled()
  })
})

describe("el cupo de la cuenta no deja bloquear al dueño", () => {
  it("si correo+IP está agotado, niega sin consultar la base", async () => {
    puedeIntentar.mockResolvedValue({ permitido: false, motivo: "correo_ip" })
    await expect(autorizar()).rejects.toThrow("RATE_LIMITED")
    expect(buscarUsuario).not.toHaveBeenCalled()
  })

  it("el bloqueo es por IP: la llave cambia con la IP, con el mismo correo", async () => {
    const llaves = new Set<string>()
    puedeIntentar.mockImplementation(async (llaveCorreoIp: string) => {
      llaves.add(llaveCorreoIp)
      return { permitido: true, motivo: null }
    })
    await autorizar({ ip: "198.51.100.1" })
    await autorizar({ ip: IP_HABITUAL })
    // Dos llaves distintas para el mismo correo: agotar una no agota la otra,
    // que es justo lo que evita que un tercero deje fuera al dueño.
    expect(llaves.size).toBe(2)
    const [a, b] = [...llaves]
    expect(a.split(":")[0]).toBe(b.split(":")[0])
    expect(a.split(":")[1]).not.toBe(b.split(":")[1])
  })

  it("con el global agotado, una IP desconocida no pasa y una conocida sí", async () => {
    // Esto es lo que evita intentos ilimitados repartidos entre muchas IPs.
    puedeIntentar.mockImplementation(async (_ci: string, _c: string, conocida: boolean) =>
      conocida ? { permitido: true, motivo: null } : { permitido: false, motivo: "correo_global" },
    )

    ipConocida.mockResolvedValue(false)
    await expect(autorizar()).rejects.toThrow("RATE_LIMITED")

    ipConocida.mockResolvedValue(true)
    expect(await autorizar()).toMatchObject({ id: "u1" })
  })
})

describe("todos los fallos cuestan lo mismo", () => {
  it("contraseña incorrecta registra el fallo", async () => {
    expect(await autorizar({ password: "la-que-no-es" })).toBeNull()
    expect(registrarFallo).toHaveBeenCalledTimes(1)
    expect(registrarExito).not.toHaveBeenCalled()
  })

  it("usuario inexistente registra el fallo igual", async () => {
    buscarUsuario.mockResolvedValue(null)
    expect(await autorizar()).toBeNull()
    expect(registrarFallo).toHaveBeenCalledTimes(1)
  })

  it("usuario desactivado registra el fallo igual", async () => {
    buscarUsuario.mockResolvedValue({
      id: "u1",
      email: EMAIL,
      name: "Rosa",
      role: "admin",
      active: false,
      password_hash: await hash("contrasena-correcta", 4),
    })
    expect(await autorizar()).toBeNull()
    expect(registrarFallo).toHaveBeenCalledTimes(1)
  })
})

describe("ni el correo ni la IP viajan en claro", () => {
  it("las llaves de la cuenta son hash:hash", async () => {
    await autorizar({ password: "la-que-no-es" })
    const texto = JSON.stringify([
      ...puedeIntentar.mock.calls,
      ...registrarFallo.mock.calls,
      ...ipConocida.mock.calls,
    ])
    expect(texto).not.toContain("rosa")
    expect(texto).not.toContain("ejemplo.mx")
    expect(texto).not.toContain(IP_HABITUAL)
    for (const [llave] of puedeIntentar.mock.calls) {
      expect(llave).toMatch(/^[0-9a-f]{64}:[0-9a-f]{64}$/)
    }
  })
})

describe("no regresión: la política de configuración no cambió", () => {
  it("en producción sin almacén cierra la puerta", async () => {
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
    puedeIntentar.mockRejectedValue(new Error("Upstash no responde"))
    expect(await autorizar()).toMatchObject({ id: "u1" })
  })

  it("toma la primera IP de x-forwarded-for", async () => {
    await autorizar()
    expect(porIp).toHaveBeenCalledWith(IP_HABITUAL)
  })
})
