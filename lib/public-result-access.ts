import { createHash, randomBytes } from "crypto"
import { prisma } from "@/lib/prisma"

const TOKEN_BYTES = 32
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex")
}

/** Crea una capacidad independiente; no guarda nunca el token en claro. */
export async function createPublicResultAccess(leadId: string) {
  const token = randomBytes(TOKEN_BYTES).toString("base64url")
  await prisma.publicResultAccess.create({
    data: { lead_id: leadId, token_hash: hashToken(token) },
  })
  return token
}

export async function resolvePublicResultAccess(token: string) {
  if (!TOKEN_PATTERN.test(token)) return null

  const access = await prisma.publicResultAccess.findFirst({
    where: { token_hash: hashToken(token), revoked_at: null },
    include: { lead: true },
  })
  if (!access) return null

  // No afecta la autorización si este dato de auditoría falla posteriormente.
  void prisma.publicResultAccess.update({
    where: { id: access.id },
    data: { last_used_at: new Date() },
  }).catch((error) => console.error("Error registrando uso de enlace público:", error))

  return access
}

export function isPublicResultToken(value: string) {
  return TOKEN_PATTERN.test(value)
}
