import { MINIMO_CONTRASENA } from "./contrasena"

/**
 * Lee los argumentos de `prisma/create-admin.ts`.
 *
 * Existe aparte porque la forma de llamarlo cambia según de dónde salga la
 * contraseña, y eso se colaba un error: con BRUJULA_ADMIN_PASSWORD el uso es
 * `<email> [nombre]`, así que el nombre viene en argv[3]; sin ella, argv[3] es
 * la contraseña y el nombre está en argv[4]. Leer el nombre siempre de argv[4]
 * hacía que `… correo@x "Rosa"` creara un usuario llamado "Admin".
 *
 * `argv` es el completo de Node (los argumentos empiezan en el índice 2).
 * `env` solo necesita traer BRUJULA_ADMIN_PASSWORD; se pide así, y no el
 * `process.env` entero, para poder probarla sin tocar el entorno.
 */
export function leerArgumentosCreateAdmin(
  argv: string[],
  env: Record<string, string | undefined>,
) {
  const porVariable = env.BRUJULA_ADMIN_PASSWORD
  const email = argv[2]

  if (porVariable) {
    return {
      email,
      password: porVariable,
      name: argv[3] || "Admin",
      passwordPorArgv: false,
    }
  }

  return {
    email,
    password: argv[3],
    name: argv[4] || "Admin",
    passwordPorArgv: Boolean(argv[3]),
  }
}

export const USO = [
  `Uso: BRUJULA_ADMIN_PASSWORD='<contraseña-de-${MINIMO_CONTRASENA}+-caracteres>' npx tsx prisma/create-admin.ts <email> [nombre]`,
  `     (o, menos seguro) npx tsx prisma/create-admin.ts <email> <contraseña-de-${MINIMO_CONTRASENA}+-caracteres> [nombre]`,
].join("\n")
