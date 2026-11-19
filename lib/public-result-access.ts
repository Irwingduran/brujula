import { createHash, randomBytes } from "crypto"
import { prisma } from "@/lib/prisma"

/**
 * Enlaces públicos con capacidad opaca. Del token sólo se guarda su hash
 * SHA-256, así que el valor que viaja en un correo no se puede sacar de la
 * base. Un token apunta a un Lead (resultado del wizard) o a una
 * VisitaExterna (diagnóstico de una visita por fuera), nunca a los dos.
 *
 * Ninguno caduca y nada los revoca solo: cada envío acuña el suyo y los
 * anteriores siguen sirviendo, para no romper en silencio un enlace que el
 * negocio ya recibió. Revocar es una acción manual y explícita.
 */

const TOKEN_BYTES = 32
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/

/** Ventana para no contar dos aperturas por recargar la misma página. */
const VENTANA_APERTURA_MS = 30 * 60 * 1000

export type CanalEnvio = "manual" | "correo" | "whatsapp"

export interface DestinoAcceso {
  leadId?: string | null
  visitaExternaId?: string | null
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex")
}

/**
 * Crea una capacidad independiente; no guarda nunca el token en claro. El
 * canal y el destinatario quedan en la fila para poder medir después cuántos
 * se mandaron y cuántos se abrieron, por canal, sin ensuciar la URL con
 * parámetros que se pierden al reenviarla.
 */
export async function createPublicAccess(
  destino: DestinoAcceso,
  envio: { canal?: CanalEnvio; destinatario?: string | null } = {},
) {
  const { leadId, visitaExternaId } = destino
  if (Boolean(leadId) === Boolean(visitaExternaId)) {
    throw new Error("Un enlace público apunta a un lead o a una visita, nunca a los dos ni a ninguno.")
  }

  const canal = envio.canal ?? "manual"
  const token = randomBytes(TOKEN_BYTES).toString("base64url")
  await prisma.publicResultAccess.create({
    data: {
      lead_id: leadId ?? null,
      visita_externa_id: visitaExternaId ?? null,
      token_hash: hashToken(token),
      canal,
      destinatario: envio.destinatario ?? null,
      // "manual" es copiar el enlace: todavía no se mandó a nadie.
      enviado_at: canal === "manual" ? null : new Date(),
    },
  })
  return token
}

/** Firma anterior, para los caminos del resultado del wizard. */
export async function createPublicResultAccess(leadId: string) {
  return createPublicAccess({ leadId })
}

export async function resolvePublicResultAccess(token: string) {
  if (!TOKEN_PATTERN.test(token)) return null

  const access = await prisma.publicResultAccess.findFirst({
    where: { token_hash: hashToken(token), revoked_at: null },
    include: { lead: true, visita_externa: true },
  })
  if (!access) return null

  // Las aperturas se cuentan aquí, al servir la página, y no con un píxel de
  // correo: Gmail los bloquea o los precachea, que es por lo que
  // `emails_abiertos` nunca fue una señal confiable (BUG-021). Se descuentan
  // las recargas dentro de la ventana para no inflar la cuenta.
  const ahora = new Date()
  const ultima = access.last_used_at
  const nuevaApertura = !ultima || ahora.getTime() - ultima.getTime() > VENTANA_APERTURA_MS

  // No afecta la autorización si este dato de auditoría falla posteriormente.
  void prisma.publicResultAccess
    .update({
      where: { id: access.id },
      data: {
        last_used_at: ahora,
        ...(nuevaApertura ? { aperturas: { increment: 1 } } : {}),
        ...(access.primera_apertura_at ? {} : { primera_apertura_at: ahora }),
      },
    })
    .catch((error) => console.error("Error registrando uso de enlace público:", error))

  return access
}

/**
 * Resuelve el token sin registrar nada. Para cuando el token sólo identifica
 * al negocio y no significa que haya leído su diagnóstico: precargar el
 * wizard, por ejemplo. Contarlo ahí inflaría las aperturas con algo que no
 * es una lectura.
 */
export async function resolverAccesoSinContar(token: string) {
  if (!TOKEN_PATTERN.test(token)) return null
  return prisma.publicResultAccess.findFirst({
    where: { token_hash: hashToken(token), revoked_at: null },
    include: { visita_externa: true },
  })
}

/** Revocación manual: el enlace deja de abrir, los demás del mismo destino siguen. */
export async function revocarAcceso(id: string) {
  await prisma.publicResultAccess.update({ where: { id }, data: { revoked_at: new Date() } })
}

export function isPublicResultToken(value: string) {
  return TOKEN_PATTERN.test(value)
}
