// A3 — La decisión de qué hacer con un intento de login, probada sin servidor,
// sin Redis y sin base. Es la pieza que decide si el panel queda cerrado.
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
  contarEnMemoria,
  decidirLogin,
  llaveDeEmail,
  llaveDeIp,
  olvidarEnMemoria,
  reiniciarMemoria,
  type EstadoLimitador,
} from "@/lib/auth/login-limite"

const decidir = (
  produccion: boolean,
  estado: EstadoLimitador["tipo"],
  emergencia = false,
) => decidirLogin({ produccion, estado: { tipo: estado }, emergencia })

describe("decidirLogin", () => {
  it("pasarse del cupo niega, en producción y fuera", () => {
    expect(decidir(true, "excedido")).toBe("negar")
    expect(decidir(false, "excedido")).toBe("negar")
    // Ni la salida de emergencia abre la puerta a quien ya se pasó.
    expect(decidir(true, "excedido", true)).toBe("negar")
  })

  it("en producción sin Redis el login queda CERRADO", () => {
    expect(decidir(true, "sin_configurar")).toBe("error_config")
  })

  it("la salida de emergencia abre producción sin Redis", () => {
    expect(decidir(true, "sin_configurar", true)).toBe("permitir")
  })

  it("fuera de producción sin Redis se deja pasar", () => {
    // Desarrollo y el servidor de pruebas corren con Upstash vacío.
    expect(decidir(false, "sin_configurar")).toBe("permitir")
  })

  it("si Redis está configurado pero no responde, se deja pasar", () => {
    // Que Upstash se caiga no debe dejar al dueño fuera de su panel.
    expect(decidir(true, "fallo")).toBe("permitir")
    expect(decidir(false, "fallo")).toBe("permitir")
  })

  it("con cupo disponible se deja pasar", () => {
    expect(decidir(true, "permitido")).toBe("permitir")
  })
})

describe("llave del correo", () => {
  it("es un hash: el correo no viaja en claro a Upstash", () => {
    const llave = llaveDeEmail("Rosa@Ejemplo.MX")
    expect(llave).toMatch(/^[0-9a-f]{64}$/)
    expect(llave).not.toContain("rosa")
    expect(llave).not.toContain("@")
    // Mismo correo con otras mayúsculas o espacios cuenta como el mismo.
    expect(llaveDeEmail("  rosa@ejemplo.mx ")).toBe(llave)
    expect(llaveDeEmail("otra@ejemplo.mx")).not.toBe(llave)
  })
})

describe("llave de la IP (M-2)", () => {
  const original = process.env.NEXTAUTH_SECRET
  afterEach(() => {
    if (original === undefined) delete process.env.NEXTAUTH_SECRET
    else process.env.NEXTAUTH_SECRET = original
  })

  it("es un HMAC con el secreto: la IP no aparece y no se invierte por fuerza bruta", () => {
    process.env.NEXTAUTH_SECRET = "secreto-de-pruebas"
    const llave = llaveDeIp("203.0.113.7")
    expect(llave).toMatch(/^[0-9a-f]{64}$/)
    expect(llave).not.toContain("203")
    // Misma IP, misma llave; otra IP, otra llave.
    expect(llaveDeIp("203.0.113.7")).toBe(llave)
    expect(llaveDeIp("198.51.100.1")).not.toBe(llave)
  })

  it("cambiar el secreto cambia las llaves (rotarlo borra las IPs conocidas)", () => {
    process.env.NEXTAUTH_SECRET = "uno"
    const conUno = llaveDeIp("203.0.113.7")
    process.env.NEXTAUTH_SECRET = "dos"
    expect(llaveDeIp("203.0.113.7")).not.toBe(conUno)
  })

  it("sin secreto degrada en vez de lanzar, para no tapar el error de configuración", () => {
    delete process.env.NEXTAUTH_SECRET
    expect(() => llaveDeIp("203.0.113.7")).not.toThrow()
    expect(llaveDeIp("203.0.113.7")).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe("respaldo en memoria (solo para cuando Redis falla)", () => {
  beforeEach(() => reiniciarMemoria())

  it("cuenta hasta el tope y después marca excedido", () => {
    for (let i = 1; i <= 5; i++) {
      expect(contarEnMemoria("email:x", 5, 60_000).excedido).toBe(false)
    }
    expect(contarEnMemoria("email:x", 5, 60_000).excedido).toBe(true)
  })

  it("cada llave cuenta por separado y se puede olvidar", () => {
    contarEnMemoria("email:a", 1, 60_000)
    expect(contarEnMemoria("email:a", 1, 60_000).excedido).toBe(true)
    expect(contarEnMemoria("email:b", 1, 60_000).excedido).toBe(false)

    // Entrar bien olvida los fallos de esa cuenta.
    olvidarEnMemoria("email:a")
    expect(contarEnMemoria("email:a", 1, 60_000).excedido).toBe(false)
  })

  it("la ventana vencida arranca la cuenta de nuevo", () => {
    expect(contarEnMemoria("email:v", 1, 0).excedido).toBe(false)
    expect(contarEnMemoria("email:v", 1, 0).excedido).toBe(false)
  })
})
