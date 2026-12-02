/**
 * Largo mínimo de contraseña del panel. Está aquí y no repetido en cada lugar
 * para que la API (/api/users) y el script de creación no se desincronicen:
 * antes el script aceptaba 8 y la API exigía 12, así que por el script se
 * podía crear un admin con una contraseña que la API habría rechazado.
 */
export const MINIMO_CONTRASENA = 12

export function contrasenaValida(valor: unknown): valor is string {
  return typeof valor === "string" && valor.length >= MINIMO_CONTRASENA
}
