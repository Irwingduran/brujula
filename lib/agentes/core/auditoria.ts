import { prisma } from "@/lib/prisma"
import type { Agente } from "./permisos"
import { despuesDeResponder } from "./segundo-plano"

// Bitácora de agentes. Es apéndice: no se edita nunca. Lo único que la borra
// es la purga por retención del cron (app/api/cron/purge-agentes).
//
// Lo que NUNCA entra en `detalle`: el token (ni su hash), el cuerpo completo de
// una petición, y datos personales del cliente (nombre, email, teléfono, notas).
// Para eso están las tablas del negocio. Aquí solo va lo que sirve para
// entender por qué una llamada pasó o se rechazó.

export type ResultadoAuditoria = "ok" | "rechazado" | "error" | "duplicado"

export type EntradaAuditoria = {
  agente: Agente | string
  credencial_id?: string | null
  accion: string
  recurso?: string | null
  request_id?: string | null
  resultado: ResultadoAuditoria
  status_http?: number | null
  detalle?: Record<string, unknown> | null
  ip?: string | null
}

/**
 * Guarda una entrada. No lanza: una bitácora caída no debe tumbar la petición
 * que estaba registrando, pero sí queda gritado en el log del servidor.
 */
export async function registrarAuditoria(entrada: EntradaAuditoria) {
  try {
    await prisma.auditoriaAgente.create({
      data: {
        agente: entrada.agente,
        credencial_id: entrada.credencial_id ?? null,
        accion: entrada.accion,
        recurso: entrada.recurso ?? null,
        request_id: entrada.request_id ?? null,
        resultado: entrada.resultado,
        status_http: entrada.status_http ?? null,
        detalle: entrada.detalle ? JSON.parse(JSON.stringify(entrada.detalle)) : undefined,
        ip: entrada.ip ?? null,
      },
    })
  } catch (error) {
    console.error("[agentes] No se pudo escribir la bitácora:", error)
  }
}

/**
 * Para registrar sin hacer esperar a quien responde. Se usa en los caminos
 * donde la bitácora es constancia y no parte del contrato de la respuesta.
 *
 * Pasa por `despuesDeResponder` y no por `void`: en una función serverless el
 * runtime puede congelarse al responder, y la constancia se perdería a medias.
 */
export function registrarAuditoriaEnSegundoPlano(entrada: EntradaAuditoria) {
  despuesDeResponder(() => registrarAuditoria(entrada))
}
