import { prisma } from "@/lib/prisma"
import { claveDeEvento, registrarEventoDominio } from "@/lib/agentes/eventos-dominio"
import { ResultadoValidadorSchema, esPublicable } from "@/lib/validador/resultado"

/**
 * Publicación manual del resultado de Estocolmo: el botón del admin. Sólo
 * publica una validación `recibida` cuyo resultado traiga componentes; deja
 * constancia humana en revisado_at/revision_comentario. El camino automático
 * publica directo en el endpoint y no pasa por aquí.
 */
export async function publicarValidacion(
  id: string,
  comentario: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const v = await prisma.validacion.findUnique({
    where: { id },
    select: { estado: true, resultado: true, publicado_at: true, lead_id: true },
  })
  if (!v) return { ok: false, error: "Validación desconocida" }
  if (v.publicado_at) return { ok: false, error: "Ya estaba publicada" }
  if (v.estado !== "recibida") return { ok: false, error: `Sólo se publica una validación recibida (está «${v.estado}»)` }

  const parsed = ResultadoValidadorSchema.safeParse(v.resultado)
  if (!parsed.success || !esPublicable(parsed.data)) {
    return { ok: false, error: "El resultado no trae componentes publicables" }
  }

  // La publicación y su aviso, en una sola transacción: publicar es el hito que
  // arranca el seguimiento, y no debe poder quedar publicado sin avisar.
  await prisma.$transaction(async (tx) => {
    await tx.validacion.update({
      where: { id },
      data: {
        estado: "publicada",
        publicado_at: new Date(),
        revisado_at: new Date(),
        revision_comentario: comentario || "publicación manual",
      },
    })
    await registrarEventoDominio(tx, {
      tipo: "validacion.publicada",
      clave: claveDeEvento("validacion.publicada", id),
      payload: { validacion_id: id, lead_id: v.lead_id },
    })
  })
  return { ok: true }
}

/** El rechazo del admin: el resultado no sale, con el porqué apuntado. */
export async function rechazarValidacion(
  id: string,
  comentario: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const v = await prisma.validacion.findUnique({ where: { id }, select: { estado: true, publicado_at: true } })
  if (!v) return { ok: false, error: "Validación desconocida" }
  if (v.publicado_at) return { ok: false, error: "Ya está publicada; lo publicado no se rechaza desde aquí" }
  await prisma.validacion.update({
    where: { id },
    data: { estado: "rechazada", revisado_at: new Date(), revision_comentario: comentario || "rechazada sin comentario" },
  })
  return { ok: true }
}
