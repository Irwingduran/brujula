// B-1 — El nombre se leía siempre de argv[4], pero con BRUJULA_ADMIN_PASSWORD
// el uso es `<email> [nombre]`: el nombre venía en argv[3] y se ignoraba, así
// que `… correo@x "Rosa"` creaba un usuario llamado "Admin".
import { describe, expect, it } from "vitest"
import { leerArgumentosCreateAdmin } from "@/lib/auth/create-admin-args"

// process.argv real: [node, script, ...argumentos]
const argv = (...args: string[]) => ["node", "create-admin.ts", ...args]
const CONTRASENA = "contrasena-de-16-caracteres"

describe("leerArgumentosCreateAdmin", () => {
  it("con la variable, el nombre sale del primer argumento extra", () => {
    const r = leerArgumentosCreateAdmin(argv("rosa@ejemplo.mx", "Rosa"), {
      BRUJULA_ADMIN_PASSWORD: CONTRASENA,
    })
    expect(r).toEqual({
      email: "rosa@ejemplo.mx",
      password: CONTRASENA,
      name: "Rosa",
      passwordPorArgv: false,
    })
  })

  it("con la variable y sin nombre, queda Admin", () => {
    const r = leerArgumentosCreateAdmin(argv("rosa@ejemplo.mx"), {
      BRUJULA_ADMIN_PASSWORD: CONTRASENA,
    })
    expect(r.name).toBe("Admin")
    expect(r.password).toBe(CONTRASENA)
  })

  it("sin la variable, argv[3] es la contraseña y argv[4] el nombre", () => {
    const r = leerArgumentosCreateAdmin(argv("rosa@ejemplo.mx", CONTRASENA, "Rosa"), {})
    expect(r).toEqual({
      email: "rosa@ejemplo.mx",
      password: CONTRASENA,
      name: "Rosa",
      passwordPorArgv: true,
    })
  })

  it("la variable gana sobre argv[3], que entonces es el nombre", () => {
    const r = leerArgumentosCreateAdmin(argv("rosa@ejemplo.mx", "Rosa"), {
      BRUJULA_ADMIN_PASSWORD: "la-de-la-variable-larga",
    })
    expect(r.password).toBe("la-de-la-variable-larga")
    expect(r.name).toBe("Rosa")
    expect(r.passwordPorArgv).toBe(false)
  })

  it("sin argumentos no inventa nada", () => {
    const r = leerArgumentosCreateAdmin(argv(), {})
    expect(r.email).toBeUndefined()
    expect(r.password).toBeUndefined()
    expect(r.passwordPorArgv).toBe(false)
  })
})
