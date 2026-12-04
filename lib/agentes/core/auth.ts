import { prisma } from "@/lib/prisma"
import { getClientIp } from "@/lib/http/client-ip"
import { registrarAuditoriaEnSegundoPlano } from "./auditoria"
import { despuesDeResponder } from "./segundo-plano"
import {
  modoDelLimite,
  puedeAnotarExcesoObservado,
  puedeRegistrarRechazo,
  registrarRechazoPorIp,
  revisarLimite,
  revisarLimitePorIp,
  segundosDeEspera,
  TOPE_RECHAZOS,
} from "./rate-limit"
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
/**
 * Qué credenciales de ese agente servirían hoy, y con qué scopes.
 *
 * Las mismas tres condiciones de vigencia que aplica `autenticarAgente` más
 * abajo (activa, sin revocar, sin vencer), aquí para que el Resumen del admin
 * no tenga su propia copia: si la lista de condiciones crece, la pantalla no
 * se queda diciendo «conectado» por una credencial que ya no abre nada.
 */
export async function credencialesVigentes(agente: Agente) {
  return prisma.agenteCredencial.findMany({
    where: {
      agente,
      activo: true,
      revocada_at: null,
      OR: [{ expira_at: null }, { expira_at: { gt: new Date() } }],
    },
    select: { id: true, nombre: true, permisos: true, last_used_at: true },
    orderBy: { created_at: "desc" },
  })
}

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
 *
 * @deprecated La reemplaza `autorizarAgenteConLimites`, que además revisa el
 * cupo por IP, el cupo del agente y el tope de la bitácora. Esta se conserva
 * solo por si alguien la importa; las cuatro rutas ya no la usan.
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

/**
 * Resultado de autorizar una ruta de agente con todos los frenos puestos.
 * Tipado en vez de boolean porque ahora hay tres salidas, no dos: el 429 es
 * nuevo y las rutas tienen que poder distinguirlo del 401.
 */
export type ResultadoAutorizacion =
  | { tipo: "ok"; agente: AgenteAutenticado }
  | { tipo: "no_autorizado"; rechazo: RechazoAuth }
  | { tipo: "limite"; espera: number }

/**
 * La que usan las rutas de Kioto y Estocolmo. Orden: cupo por IP (antes de
 * tocar la base), autenticación, cupo del agente, bitácora.
 *
 * El cupo del agente respeta `modoDelLimite()`: en «observar» solo deja una
 * fila `limite.excedido_observado` y la petición pasa, para que el dueño vea el
 * uso real antes de arriesgarse a cortarle las capturas a una visita.
 */
export async function autorizarAgenteConLimites(
  request: Request,
  opciones: { agente: Agente; permiso: Permiso; accion: string; recurso?: string | null },
): Promise<ResultadoAutorizacion> {
  const ip = getClientIp(request)
  const base = {
    agente: opciones.agente,
    accion: opciones.accion,
    recurso: opciones.recurso ?? null,
    ip,
  }

  // 1) Cupo por IP: protege de tokens inventados, no del uso legítimo.
  const limitePorIp = await revisarLimitePorIp(ip)
  if (!limitePorIp.success) {
    return { tipo: "limite", espera: segundosDeEspera(limitePorIp) }
  }

  // 2) ¿Quién es?
  const resultado = await autenticarAgente(request, opciones)
  if (!resultado.ok) {
    // Solo los rechazos gastan cupo por IP: un token válido no paga nada.
    await registrarRechazoPorIp(ip)

    const cupoDeBitacora = await puedeRegistrarRechazo(ip)
    if (cupoDeBitacora.registrar) {
      registrarAuditoriaEnSegundoPlano({
        ...base,
        accion: cupoDeBitacora.masivo ? "auth.rechazo_masivo" : "auth.rechazo",
        resultado: "rechazado",
        status_http: resultado.rechazo.status,
        detalle: cupoDeBitacora.masivo
          ? { intentos_en_ventana: cupoDeBitacora.intentos, tope: TOPE_RECHAZOS }
          : { motivo: resultado.rechazo.motivo, permiso: opciones.permiso },
      })
    }
    return { tipo: "no_autorizado", rechazo: resultado.rechazo }
  }

  // 3) Cupo del agente, en el modo configurado.
  const limite = await revisarLimite(resultado.agente, opciones.permiso)
  if (!limite.success) {
    const espera = segundosDeEspera(limite)
    const modo = modoDelLimite()
    if (modo === "bloquear") {
      registrarAuditoriaEnSegundoPlano({
        ...base,
        credencial_id: resultado.agente.credencialId,
        accion: "limite.excedido",
        resultado: "rechazado",
        status_http: 429,
        detalle: { permiso: opciones.permiso, espera_s: espera },
      })
      return { tipo: "limite", espera }
    }
    if (await puedeAnotarExcesoObservado(opciones.agente)) {
      registrarAuditoriaEnSegundoPlano({
        ...base,
        credencial_id: resultado.agente.credencialId,
        accion: "limite.excedido_observado",
        resultado: "ok",
        detalle: { permiso: opciones.permiso, espera_s: espera, modo: "observar" },
      })
    }
  }

  registrarAuditoriaEnSegundoPlano({
    ...base,
    credencial_id: resultado.agente.credencialId,
    resultado: "ok",
    detalle: { via: resultado.agente.via, permiso: opciones.permiso },
  })
  return { tipo: "ok", agente: resultado.agente }
}
