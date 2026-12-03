import { timingSafeEqual } from "crypto"
import { autorizarAgenteConBitacora, autorizarAgenteConLimites } from "@/lib/agentes/core/auth"

/**
 * El agente se identifica con AGENTE_VISITAS_TOKEN en `Authorization: Bearer`.
 * Sin token configurado se rechaza todo: las rutas /api/agente/* no existen
 * para nadie hasta que se habiliten a propósito.
 *
 * Desde PR2 esto es una fachada: la verificación de verdad vive en
 * lib/agentes/core/auth.ts, que además acepta credenciales emitidas en la base
 * y deja constancia en la bitácora. Esta versión síncrona se conserva porque
 * mira solo la variable de entorno; las rutas usan `autorizarAgenteAsync`.
 */
export function autorizarAgente(request: Request): boolean {
  const esperado = process.env.AGENTE_VISITAS_TOKEN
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
 * credencial de Kioto emitida en la base, y registra el intento en la
 * bitácora. El contrato de las rutas no cambia: sigue siendo un sí o un no.
 */
export async function autorizarAgenteAsync(
  request: Request,
  opciones: { accion: string; recurso?: string | null; escribe?: boolean },
): Promise<boolean> {
  const resultado = await autorizarAgenteConBitacora(request, {
    agente: "kioto",
    permiso: opciones.escribe === false ? "visitas:read" : "visitas:write",
    accion: opciones.accion,
    recurso: opciones.recurso ?? null,
  })
  return resultado.ok
}

/** "ok" | "no_autorizado" | { limite: segundos de espera } */
export type ResultadoFachada = "ok" | "no_autorizado" | { limite: number }

/**
 * La que usan las rutas desde el PR B. Devuelve un resultado tipado, no un
 * boolean, porque ahora hay un tercer caso: el 429 por cupo.
 *
 * El contrato de las rutas no cambia en uso normal: "ok" sigue el curso,
 * "no_autorizado" responde el mismo 401 de siempre, y el 429 solo aparece ante
 * abuso (cupo por IP) o con AGENTES_LIMITE_MODO=bloquear.
 */
export async function autorizarAgenteDetallado(
  request: Request,
  opciones: { accion: string; recurso?: string | null; escribe?: boolean },
): Promise<ResultadoFachada> {
  const r = await autorizarAgenteConLimites(request, {
    agente: "kioto",
    permiso: opciones.escribe === false ? "visitas:read" : "visitas:write",
    accion: opciones.accion,
    recurso: opciones.recurso ?? null,
  })
  if (r.tipo === "ok") return "ok"
  if (r.tipo === "limite") return { limite: r.espera }
  return "no_autorizado"
}
