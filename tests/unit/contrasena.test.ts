// A6 — El mínimo de contraseña vive en un solo lugar: antes el script de
// creación aceptaba 8 y la API exigía 12, así que por el script se podía
// crear un admin con una contraseña que la API habría rechazado.
import { describe, expect, it } from "vitest"
import { MINIMO_CONTRASENA, contrasenaValida } from "@/lib/auth/contrasena"

describe("mínimo de contraseña", () => {
  it("son 12 caracteres", () => {
    expect(MINIMO_CONTRASENA).toBe(12)
  })

  it("rechaza 11 y acepta 12", () => {
    expect(contrasenaValida("a".repeat(11))).toBe(false)
    expect(contrasenaValida("a".repeat(12))).toBe(true)
  })

  it("rechaza lo que no es texto", () => {
    for (const valor of [undefined, null, 123456789012, {}]) {
      expect(contrasenaValida(valor)).toBe(false)
    }
  })
})
