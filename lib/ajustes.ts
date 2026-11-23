import { prisma } from "@/lib/prisma"

/**
 * Ajustes de operación guardados en la base (tabla Ajuste): se cambian desde
 * el admin y aplican al instante, sin redeploy. Sin fila guardada gana el
 * valor por defecto del código, así que una tabla vacía no apaga nada.
 */
export async function leerAjuste(clave: string, defecto: string): Promise<string> {
  const fila = await prisma.ajuste.findUnique({ where: { clave }, select: { valor: true } })
  return fila?.valor ?? defecto
}

export async function fijarAjuste(clave: string, valor: string): Promise<void> {
  await prisma.ajuste.upsert({
    where: { clave },
    update: { valor },
    create: { clave, valor },
  })
}

/**
 * Encargo automático de la conciliación a Valente cuando llega la visita del
 * agente. Nace prendido: se apaga desde /admin/visitas si hace falta recuperar
 * el control manual (el script de siempre sigue funcionando en los dos modos).
 */
export const VALIDACION_AUTOMATICA = "validacion_automatica"

export async function validacionAutomatica(): Promise<boolean> {
  return (await leerAjuste(VALIDACION_AUTOMATICA, "1")) === "1"
}

/**
 * Publicación del resultado de Valente: en automático (el default) se vuelve
 * el diagnóstico visible en cuanto llega; en manual queda `recibida` hasta que
 * el admin lo apruebe con el botón. Sólo el admin toca este interruptor.
 */
export const PUBLICACION_AUTOMATICA = "publicacion_automatica"

export async function publicacionAutomatica(): Promise<boolean> {
  return (await leerAjuste(PUBLICACION_AUTOMATICA, "1")) === "1"
}
