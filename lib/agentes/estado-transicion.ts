import type { PrismaClient } from "@prisma/client"

/**
 * Cómo va la migración de Kioto y Estocolmo de su token por variable de
 * entorno a una credencial emitida en la base.
 *
 * Existe para contestar una sola pregunta sin adivinar: ¿ya se puede vaciar la
 * variable? Se puede cuando el agente tiene credencial propia, la está usando,
 * y hace días que nadie entra por el camino viejo.
 *
 * Solo lee. Nunca devuelve tokens, hashes ni valores de variables: de las
 * variables solo dice si están definidas.
 */

export const VARIABLE_DE_TRANSICION = {
  kioto: "AGENTE_VISITAS_TOKEN",
  estocolmo: "VALIDADOR_TOKEN",
} as const

export type EstadoDeAgente = {
  agente: string
  credenciales: {
    prefijo: string
    permisos: string[]
    last_used_at: Date | null
    expira_at: Date | null
  }[]
  /** Solo si existe, nunca su valor. */
  variableDefinida: boolean | null
  usosPorVariable: number
  ultimoUsoPorVariable: Date | null
  veredicto: string
  seguroVaciar: boolean
}

type Cliente = Pick<PrismaClient, "agenteCredencial" | "auditoriaAgente">

export async function estadoDeTransicion(
  prisma: Cliente,
  { dias = 7, ahora = new Date(), env = process.env as Record<string, string | undefined> } = {},
): Promise<EstadoDeAgente[]> {
  const desde = new Date(ahora.getTime() - dias * 24 * 60 * 60 * 1000)
  const agentes = ["kioto", "estocolmo", "lisboa"] as const
  const estados: EstadoDeAgente[] = []

  for (const agente of agentes) {
    const credenciales = await prisma.agenteCredencial.findMany({
      where: {
        agente,
        activo: true,
        revocada_at: null,
        OR: [{ expira_at: null }, { expira_at: { gt: ahora } }],
      },
      select: { prefijo: true, permisos: true, last_used_at: true, expira_at: true },
      orderBy: { created_at: "desc" },
    })

    // Las filas con `via: "env"` las escribe el camino de transición.
    const porVariable = await prisma.auditoriaAgente.findMany({
      where: {
        agente,
        resultado: "ok",
        created_at: { gte: desde },
        detalle: { path: ["via"], equals: "env" },
      },
      select: { created_at: true },
      orderBy: { created_at: "desc" },
    })

    const nombreVariable = VARIABLE_DE_TRANSICION[agente as keyof typeof VARIABLE_DE_TRANSICION]
    // Dato aparte, NO parte del veredicto: este script corre en la máquina de
    // quien lo invoca, y ahí la variable casi nunca está puesta. Si el
    // veredicto dependiera de ella diría «ya está vacía» mirando el entorno
    // equivocado, justo cuando en Vercel sigue puesta.
    const variableDefinida = nombreVariable ? Boolean(env[nombreVariable]) : null

    const usada = credenciales.some((c) => c.last_used_at && c.last_used_at >= desde)
    const seguroVaciar =
      Boolean(nombreVariable) && credenciales.length > 0 && usada && porVariable.length === 0

    estados.push({
      agente,
      credenciales,
      variableDefinida,
      usosPorVariable: porVariable.length,
      ultimoUsoPorVariable: porVariable[0]?.created_at ?? null,
      seguroVaciar,
      veredicto: veredictoDe({
        tieneVariable: Boolean(nombreVariable),
        credenciales: credenciales.length,
        usada,
        usosPorVariable: porVariable.length,
        dias,
      }),
    })
  }

  return estados
}

/**
 * El veredicto mira SOLO la base: credenciales activas, su último uso y los
 * usos por variable. A propósito no mira si la variable está definida, porque
 * eso se lee del entorno local y no dice nada de lo que hay en Vercel.
 */
function veredictoDe(d: {
  tieneVariable: boolean
  credenciales: number
  usada: boolean
  usosPorVariable: number
  dias: number
}) {
  if (!d.tieneVariable) return "no tiene camino por variable (nada que vaciar)"
  if (d.credenciales === 0) return "todavía no tiene credencial emitida"
  if (d.usosPorVariable > 0) {
    return `sigue entrando por la variable (${d.usosPorVariable} veces en ${d.dias} días)`
  }
  if (!d.usada) return `tiene credencial, pero no la ha usado en ${d.dias} días`
  return "seguro vaciar la variable"
}
