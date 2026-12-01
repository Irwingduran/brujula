// Catálogo de agentes y de scopes. Un token solo abre lo que trae escrito, y
// nada más: el de Lisboa no toca las rutas de Kioto ni las del admin.
//
// Convención del sufijo, en la que se apoya el límite de uso
// (lib/agentes/core/rate-limit.ts): `:read` es lectura, `:write` escritura.

export const AGENTES = ["lisboa", "kioto", "estocolmo"] as const
export type Agente = (typeof AGENTES)[number]

export const PERMISOS = [
  // Lisboa · seguimiento de clientes (PR4)
  "pendientes:read",
  "fichas:read",
  "borradores:write",
  "tareas:write",
  "senales:write",
  // Kioto · visitas
  "visitas:read",
  "visitas:write",
  // Estocolmo · validador
  "validaciones:read",
  "validaciones:write",
] as const
export type Permiso = (typeof PERMISOS)[number]

/**
 * Lo que puede pedir cada agente. Sirve para dos cosas: validar los scopes al
 * emitir un token, y saber qué concede el token por variable de entorno de
 * Kioto y Estocolmo mientras dure la transición (ver core/auth.ts).
 */
export const PERMISOS_POR_AGENTE: Record<Agente, readonly Permiso[]> = {
  lisboa: ["pendientes:read", "fichas:read", "borradores:write", "tareas:write", "senales:write"],
  kioto: ["visitas:read", "visitas:write"],
  estocolmo: ["validaciones:read", "validaciones:write"],
}

export function esAgente(valor: string): valor is Agente {
  return (AGENTES as readonly string[]).includes(valor)
}

export function esPermiso(valor: string): valor is Permiso {
  return (PERMISOS as readonly string[]).includes(valor)
}

/** Separa los scopes válidos del agente de los que no le corresponden. */
export function revisarPermisos(agente: Agente, pedidos: string[]) {
  const propios = PERMISOS_POR_AGENTE[agente]
  const validos: Permiso[] = []
  const rechazados: string[] = []
  for (const pedido of pedidos) {
    if (esPermiso(pedido) && propios.includes(pedido)) validos.push(pedido)
    else rechazados.push(pedido)
  }
  return { validos, rechazados }
}

/** `true` si el scope solo lee. Define qué umbral de uso se le aplica. */
export function esDeLectura(permiso: Permiso) {
  return permiso.endsWith(":read")
}
