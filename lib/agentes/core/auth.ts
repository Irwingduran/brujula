import { prisma } from "@/lib/prisma"
import { getClientIp } from "@/lib/http/client-ip"
import { registrarAuditoriaEnSegundoPlano } from "./auditoria"
import { despuesDeResponder } from "./segundo-plano"
import { PERMISOS_POR_AGENTE, type Agente, type Permiso } from "./permisos"
import { hashToken, igualesEnTiempoConstante, tokenDelHeader } from "./tokens"

// Autenticación única para todos los agentes. Antes había una copia de este
// código por agente (lib/visitas/agente-auth.ts y lib/validador/auth.ts, que
// eran idénticas); ahora las dos son fachadas de esto.
//
// Orden de rechazo, a propósito: sin header → 401; credencial que no existe,
// está revocada o venció → 401; credencial de otro agente o sin el scope → 403.
// Lo que no se sabe quién es da 401; lo que se sabe pero no alcanza da 403.

export type AgenteAutenticado = {
  credencialId: string | null
  agente: Agente
  permisos: Permiso[]
  /** "base" si vino de AgenteCredencial; "env" si fue el camino de transición. */
  via: "base" | "env"
}

export type RechazoAuth = {
  status: 401 | 403
  codigo: "no_autorizado" | "sin_permiso"
  mensaje: string
  /** Motivo para la bitácora. No sale en la respuesta. */
  motivo: string
}

export type ResultadoAuth =
  | { ok: true; agente: AgenteAutenticado }
  | { ok: false; rechazo: RechazoAuth }

const NO_AUTORIZADO = (motivo: string): ResultadoAuth => ({
  ok: false,
  rechazo: { status: 401, codigo: "no_autorizado", mensaje: "No autorizado", motivo },
})

const SIN_PERMISO = (motivo: string): ResultadoAuth => ({
  ok: false,
  rechazo: { status: 403, codigo: "sin_permiso", mensaje: "Sin permiso para esta acción", motivo },
})

/**
 * Variable de entorno de la que vive cada agente mientras no tenga credencial
 * en la base. Lisboa no tiene: su token se emite y punto, para que no haya un
 * secreto suyo viajando en la configuración del despliegue.
 */
const VARIABLE_DE_TRANSICION: Partial<Record<Agente, string>> = {
  kioto: "AGENTE_VISITAS_TOKEN",
  estocolmo: "VALIDADOR_TOKEN",
}

/**
 * Identifica al agente que manda la petición y revisa que traiga el scope.
 *
 * No responde por su cuenta: devuelve el resultado para que la ruta arme la
 * respuesta con la forma que le toque (las rutas viejas de Kioto y Estocolmo
 * tienen su propio cuerpo y no se pueden cambiar).
 */
export async function autenticarAgente(
  request: Request,
  { agente, permiso }: { agente: Agente; permiso: Permiso },
): Promise<ResultadoAuth> {
  const token = tokenDelHeader(request)
  if (!token) return NO_AUTORIZADO("sin_header")

  const credencial = await prisma.agenteCredencial.findUnique({
    where: { token_hash: hashToken(token) },
  })

  if (!credencial) return autenticarPorVariable(agente, permiso, token)

  if (!credencial.activo) return NO_AUTORIZADO("credencial_inactiva")
  if (credencial.revocada_at) return NO_AUTORIZADO("credencial_revocada")
  if (credencial.expira_at && credencial.expira_at.getTime() <= Date.now()) {
    return NO_AUTORIZADO("credencial_vencida")
  }
  if (credencial.agente !== agente) return SIN_PERMISO("credencial_de_otro_agente")
  if (!credencial.permisos.includes(permiso)) return SIN_PERMISO("falta_scope")

  // No se hace esperar a nadie por sellar la hora del último uso, pero sí se
  // espera a que termine aunque la respuesta ya salió: es el dato con el que
  // se decide si una variable de transición ya se puede vaciar.
  despuesDeResponder(() =>
    prisma.agenteCredencial.update({
      where: { id: credencial.id },
      data: { last_used_at: new Date() },
    }),
  )

  return {
    ok: true,
    agente: {
      credencialId: credencial.id,
      agente,
      permisos: credencial.permisos as Permiso[],
      via: "base",
    },
  }
}

/**
 * Camino de transición: Kioto y Estocolmo siguen entrando con su variable de
 * entorno mientras se les emite la credencial. Se conserva la regla de antes
 * tal cual, sin suavizarla: sin variable configurada se rechaza todo, y la
 * comparación es en tiempo constante.
 *
 * El token por variable concede todos los scopes de ese agente, que es lo que
 * ya podía hacer: era la llave única de sus propias rutas.
 */
function autenticarPorVariable(agente: Agente, permiso: Permiso, token: string): ResultadoAuth {
  const variable = VARIABLE_DE_TRANSICION[agente]
  if (!variable) return NO_AUTORIZADO("credencial_desconocida")

  const esperado = process.env[variable]
  if (!esperado) return NO_AUTORIZADO("variable_sin_configurar")
  if (!igualesEnTiempoConstante(token, esperado)) return NO_AUTORIZADO("credencial_desconocida")

  const permisos = PERMISOS_POR_AGENTE[agente]
  if (!permisos.includes(permiso)) return SIN_PERMISO("falta_scope")

  return {
    ok: true,
    agente: { credencialId: null, agente, permisos: [...permisos], via: "env" },
  }
}

/**
 * Atajo para las rutas que solo necesitan un sí o un no y que ya tienen su
 * propia respuesta de rechazo (Kioto y Estocolmo). Deja la constancia en la
 * bitácora en los dos casos.
 */
export async function autorizarAgenteConBitacora(
  request: Request,
  opciones: { agente: Agente; permiso: Permiso; accion: string; recurso?: string | null },
) {
  const resultado = await autenticarAgente(request, opciones)
  registrarAuditoriaEnSegundoPlano({
    agente: opciones.agente,
    credencial_id: resultado.ok ? resultado.agente.credencialId : null,
    accion: resultado.ok ? opciones.accion : "auth.rechazo",
    recurso: opciones.recurso ?? null,
    resultado: resultado.ok ? "ok" : "rechazado",
    status_http: resultado.ok ? null : resultado.rechazo.status,
    detalle: resultado.ok
      ? { via: resultado.agente.via, permiso: opciones.permiso }
      : { motivo: resultado.rechazo.motivo, permiso: opciones.permiso },
    ip: getClientIp(request),
  })
  return resultado
}
