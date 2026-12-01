import { timingSafeEqual } from "crypto"
import { autorizarAgenteConBitacora } from "@/lib/agentes/core/auth"

/**
 * El validador se identifica con VALIDADOR_TOKEN en `Authorization: Bearer`.
 * Es un token propio, distinto del de la rutina de visitas
 * (AGENTE_VISITAS_TOKEN): así se puede rotar uno sin tirar al otro, y un token
 * filtrado no abre las dos puertas.
 *
 * Sin token configurado se rechaza todo: /api/validador/* no existe para nadie
 * hasta que se habilite a propósito.
 *
 * Desde PR2 esto es una fachada: la verificación de verdad vive en
 * lib/agentes/core/auth.ts, que además acepta credenciales emitidas en la base
 * y deja constancia en la bitácora. Esta versión síncrona se conserva porque
 * mira solo la variable de entorno; las rutas usan `autorizarValidadorAsync`.
 */
export function autorizarValidador(request: Request): boolean {
  const esperado = process.env.VALIDADOR_TOKEN
  if (!esperado) return false
  const header = request.headers.get("authorization") ?? ""
  const recibido = header.startsWith("Bearer ") ? header.slice(7).trim() : ""
  if (!recibido) return false
  const a = Buffer.from(recibido)
  const b = Buffer.from(esperado)
  return a.length === b.length && timingSafeEqual(a, b)
}

/**
 * La que usan las rutas. Acepta el token por variable (como siempre) o una
 * credencial de Estocolmo emitida en la base, y registra el intento en la
 * bitácora. El contrato de las rutas no cambia: sigue siendo un sí o un no.
 */
export async function autorizarValidadorAsync(
  request: Request,
  opciones: { accion: string; recurso?: string | null; escribe?: boolean },
): Promise<boolean> {
  const resultado = await autorizarAgenteConBitacora(request, {
    agente: "estocolmo",
    permiso: opciones.escribe === false ? "validaciones:read" : "validaciones:write",
    accion: opciones.accion,
    recurso: opciones.recurso ?? null,
  })
  return resultado.ok
}
