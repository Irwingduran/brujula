import { NextResponse } from "next/server"
import { getClientIp } from "@/lib/http/client-ip"
import { autenticarAgente, type AgenteAutenticado } from "./auth"
import { registrarAuditoria, registrarAuditoriaEnSegundoPlano } from "./auditoria"
import { ConflictoDeIdempotencia, IdempotenciaEnCurso } from "./idempotencia"
import type { Agente, Permiso } from "./permisos"
import {
  puedeRegistrarRechazo,
  registrarRechazoPorIp,
  revisarLimite,
  revisarLimitePorIp,
  segundosDeEspera,
  TOPE_RECHAZOS,
} from "./rate-limit"

// Envoltorio de las rutas de agente: autenticación, cupo, bitácora y errores en
// un solo lugar, para que cada ruta se quede con su lógica y nada más.
//
// La forma de la respuesta es la que fija el contrato de /api/agentes/v1:
// todo lleva `version: 1`, y los errores van como
// `{ error: { codigo, mensaje } }`. Las rutas viejas de Kioto y Estocolmo NO
// usan esto: su cuerpo de respuesta es parte de un contrato ya acordado con
// ellos y no se toca (usan `autorizarAgenteConBitacora` de ./auth).

export const VERSION_API = 1

export type CodigoError =
  | "no_autorizado"
  | "sin_permiso"
  | "no_encontrado"
  | "conflicto"
  | "validacion"
  | "limite"
  | "lisboa_apagada"
  | "error_interno"

const STATUS_POR_CODIGO: Record<CodigoError, number> = {
  no_autorizado: 401,
  sin_permiso: 403,
  no_encontrado: 404,
  conflicto: 409,
  validacion: 422,
  limite: 429,
  lisboa_apagada: 503,
  error_interno: 500,
}

/**
 * Error que una ruta de agente puede lanzar para que salga con su código.
 *
 * `detalle` es el código fino dentro de uno genérico: un 422 puede ser
 * `sin_consentimiento`, `tope_alcanzado` o `contenido_no_permitido`, y un
 * agente que solo ve "validacion" no sabe si reintentar, reescribir el texto o
 * avisarle al dueño. La lista de `codigo` se queda corta y estable, y el fino
 * viaja en `error.detalle.codigo` —además de quedar en la bitácora.
 */
export class ErrorDeAgente extends Error {
  constructor(
    readonly codigo: CodigoError,
    mensaje: string,
    readonly detalle?: Record<string, unknown>,
  ) {
    super(mensaje)
  }
}

/** El cuerpo de error del contrato, en un solo lugar. */
export function cuerpoDeError(
  codigo: CodigoError,
  mensaje: string,
  detalle?: Record<string, unknown>,
) {
  return { version: VERSION_API, error: { codigo, mensaje, ...(detalle ? { detalle } : {}) } }
}

export function statusDeCodigo(codigo: CodigoError) {
  return STATUS_POR_CODIGO[codigo]
}

export function respuestaError(
  codigo: CodigoError,
  mensaje: string,
  opciones?: { headers?: Record<string, string>; detalle?: Record<string, unknown> },
) {
  return NextResponse.json(cuerpoDeError(codigo, mensaje, opciones?.detalle), {
    status: STATUS_POR_CODIGO[codigo],
    ...(opciones?.headers ? { headers: opciones.headers } : {}),
  })
}

export function respuestaOk(cuerpo: Record<string, unknown>, status = 200) {
  return NextResponse.json({ version: VERSION_API, ...cuerpo }, { status })
}

type Contexto = {
  agente: AgenteAutenticado
  request: Request
  ip: string
}

/**
 * Corre `handler` solo si el agente se identificó, le toca el scope y le queda
 * cupo. Deja una entrada en la bitácora en todos los caminos.
 */
export function rutaAgente(
  opciones: { agente: Agente; permiso: Permiso; accion: string },
  handler: (contexto: Contexto) => Promise<Response>,
) {
  return async function (request: Request): Promise<Response> {
    const ip = getClientIp(request)
    const base = { agente: opciones.agente, accion: opciones.accion, ip }

    // Cupo por IP ANTES de autenticar: así un token inventado no llega ni a
    // consultar la credencial ni a escribir en la bitácora. Sin esto, con
    // basura se podía llenar AuditoriaAgente y ocupar conexiones de base.
    const limitePorIp = await revisarLimitePorIp(ip)
    if (!limitePorIp.success) {
      return respuestaError("limite", "Vas muy rápido; espera un momento.", {
        headers: { "Retry-After": String(segundosDeEspera(limitePorIp)) },
      })
    }

    const auth = await autenticarAgente(request, opciones)
    if (!auth.ok) {
      // Solo los rechazos gastan cupo por IP: un token válido no paga nada.
      await registrarRechazoPorIp(ip)

      // La bitácora de rechazos tiene tope por IP: es constancia, no un
      // contador de ataques.
      const cupoDeBitacora = await puedeRegistrarRechazo(ip)
      if (cupoDeBitacora.registrar) {
        await registrarAuditoria({
          ...base,
          accion: cupoDeBitacora.masivo ? "auth.rechazo_masivo" : "auth.rechazo",
          resultado: "rechazado",
          status_http: auth.rechazo.status,
          detalle: cupoDeBitacora.masivo
            ? { intentos_en_ventana: cupoDeBitacora.intentos, tope: TOPE_RECHAZOS }
            : { motivo: auth.rechazo.motivo, permiso: opciones.permiso },
        })
      }
      return respuestaError(auth.rechazo.codigo, auth.rechazo.mensaje)
    }

    const credencial_id = auth.agente.credencialId
    const limite = await revisarLimite(auth.agente, opciones.permiso)
    if (!limite.success) {
      const espera = segundosDeEspera(limite)
      await registrarAuditoria({
        ...base,
        credencial_id,
        resultado: "rechazado",
        status_http: 429,
        detalle: { motivo: "limite_de_uso", permiso: opciones.permiso, espera_s: espera },
      })
      return respuestaError("limite", "Vas muy rápido; espera un momento.", {
        headers: { "Retry-After": String(espera) },
      })
    }
    if (limite.degradado) {
      registrarAuditoriaEnSegundoPlano({
        ...base,
        credencial_id,
        accion: "limite.degradado",
        resultado: "ok",
        detalle: { motivo: "sin_redis" },
      })
    }

    try {
      const respuesta = await handler({ agente: auth.agente, request, ip })
      registrarAuditoriaEnSegundoPlano({
        ...base,
        credencial_id,
        resultado: respuesta.status < 400 ? "ok" : "rechazado",
        status_http: respuesta.status,
        detalle: { via: auth.agente.via },
      })
      return respuesta
    } catch (error) {
      // La otra petición con la misma clave sigue trabajando: no es un
      // conflicto de datos, es «vuelve en un momento».
      if (error instanceof IdempotenciaEnCurso) {
        await registrarAuditoria({
          ...base,
          credencial_id,
          resultado: "duplicado",
          status_http: 409,
          detalle: { motivo: "solicitud_en_curso" },
        })
        return respuestaError("conflicto", error.message, {
          headers: { "Retry-After": String(error.esperaSegundos) },
        })
      }
      if (error instanceof ConflictoDeIdempotencia) {
        await registrarAuditoria({
          ...base,
          credencial_id,
          resultado: "duplicado",
          status_http: 409,
          detalle: { motivo: "request_id_reusado" },
        })
        return respuestaError("conflicto", error.message)
      }
      if (error instanceof ErrorDeAgente) {
        await registrarAuditoria({
          ...base,
          credencial_id,
          resultado: "rechazado",
          status_http: STATUS_POR_CODIGO[error.codigo],
          detalle: { codigo: error.codigo, ...(error.detalle ?? {}) },
        })
        return respuestaError(error.codigo, error.message, { detalle: error.detalle })
      }
      console.error(`[agentes] ${opciones.accion} falló:`, error)
      await registrarAuditoria({
        ...base,
        credencial_id,
        resultado: "error",
        status_http: 500,
        detalle: { motivo: "excepcion" },
      })
      return respuestaError("error_interno", "No se pudo completar la acción")
    }
  }
}
