import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { PRIVACIDAD_VERSION } from "@/lib/privacidad"

// La regla de «¿se le puede escribir?» vive SOLO aquí, a propósito: es una
// decisión legal que va a cambiar cuando el abogado revise los textos
// (decisiones #6, #7 y #8 del plan), y tiene que haber un único lugar que
// tocar. Nada de duplicarla en las rutas ni en el panel.
//
// Fuente de verdad: la tabla Consentimiento. No se mira
// `Lead.consentimiento_seguimiento_at`: la migración de PR3 existe justamente
// para que la tabla nueva sea el único lugar donde se consulta.

export const CANALES = ["whatsapp", "email"] as const
export type Canal = (typeof CANALES)[number]

/** Por ahora solo hay una. "promociones" llegará cuando haya textos para ella. */
export const FINALIDADES = ["seguimiento_plan"] as const
export type Finalidad = (typeof FINALIDADES)[number]

export const FUENTES = ["wizard", "evento", "admin", "migracion", "baja_admin"] as const
export type Fuente = (typeof FUENTES)[number]

/**
 * ¿Hay permiso vigente para escribirle por ese canal y con esa finalidad?
 *
 * Vigente = existe una fila otorgada y sin revocar. Gana la más reciente: si
 * alguien dio de baja y después volvió a dar permiso, vale el permiso nuevo.
 *
 * Sin filas responde `false`. Eso incluye a los contactos de evento sin
 * constancia y a los leads viejos cuyo relleno todavía no se corrió: el lado
 * seguro es no escribir (decisión #7 del plan).
 */
export async function tieneConsentimiento(
  contactoId: string,
  canal: Canal,
  finalidad: Finalidad = "seguimiento_plan",
) {
  const ultimo = await prisma.consentimiento.findFirst({
    where: { contacto_id: contactoId, canal, finalidad },
    orderBy: [{ otorgado_at: "desc" }, { created_at: "desc" }],
  })
  return Boolean(ultimo && !ultimo.revocado_at)
}

/** El estado de los dos canales de un tirón, para la ficha de PR4. */
export async function consentimientosDe(
  contactoId: string,
  finalidad: Finalidad = "seguimiento_plan",
) {
  const filas = await prisma.consentimiento.findMany({
    where: { contacto_id: contactoId, finalidad },
    orderBy: [{ otorgado_at: "desc" }, { created_at: "desc" }],
  })
  const porCanal = (canal: Canal) => {
    const fila = filas.find((f) => f.canal === canal)
    return fila && !fila.revocado_at
      ? { vigente: true, otorgado_at: fila.otorgado_at, fuente: fila.fuente }
      : { vigente: false, otorgado_at: null, fuente: null }
  }
  return { whatsapp: porCanal("whatsapp"), email: porCanal("email") }
}

/**
 * Registra el permiso. Idempotente por (contacto, canal, finalidad, fuente):
 * volver a llamarla con lo mismo no apila filas, para que un reintento del
 * wizard no deje tres constancias del mismo clic.
 */
export async function otorgarConsentimiento(datos: {
  contacto_id?: string | null
  lead_id?: string | null
  canal: Canal
  finalidad?: Finalidad
  otorgado_at?: Date
  version_aviso?: string | null
  fuente: Fuente
  evidencia?: string | null
}) {
  // Sin contacto ni lead no hay a quién atribuirle el permiso. Antes el filtro
  // quedaba en `{ lead_id: undefined }`, que Prisma descarta, y la búsqueda
  // devolvía la fila de CUALQUIER otro lead: un permiso ajeno.
  if (!datos.contacto_id && !datos.lead_id) {
    throw new Error("Un consentimiento necesita contacto_id o lead_id")
  }

  const finalidad = datos.finalidad ?? "seguimiento_plan"
  const dueno = datos.contacto_id
    ? { contacto_id: datos.contacto_id }
    : { contacto_id: null, lead_id: datos.lead_id }
  const mismoPermiso = {
    canal: datos.canal,
    finalidad,
    fuente: datos.fuente,
    revocado_at: null,
    ...dueno,
  }

  // Camino rápido: si ya está, no se intenta insertar.
  //
  // Con una excepción: una fila vigente ANTERIOR a la última baja del contacto
  // no es un permiso, es una fila que se quedó colgando. Devolverla haría que
  // un permiso nuevo de verdad se perdiera, y `tieneConsentimiento` seguiría
  // en false para siempre: se cierra aquí y se crea la nueva.
  const yaEsta = await prisma.consentimiento.findFirst({ where: mismoPermiso })
  if (yaEsta) {
    const ultimaBaja = datos.contacto_id ? await ultimaRevocacion(datos.contacto_id, datos.canal, finalidad) : null
    if (!ultimaBaja || yaEsta.otorgado_at > ultimaBaja) return yaEsta
    await prisma.consentimiento.update({
      where: { id: yaEsta.id },
      data: { revocado_at: ultimaBaja },
    })
  }

  try {
    return await prisma.consentimiento.create({
      data: {
        contacto_id: datos.contacto_id ?? null,
        lead_id: datos.lead_id ?? null,
        canal: datos.canal,
        finalidad,
        otorgado_at: datos.otorgado_at ?? new Date(),
        version_aviso: datos.version_aviso ?? PRIVACIDAD_VERSION,
        fuente: datos.fuente,
        evidencia: datos.evidencia ?? null,
      },
    })
  } catch (error) {
    // Otra solicitud ganó la carrera: el índice único parcial la frenó. No es
    // un error, es exactamente lo que queríamos: devolver la que quedó.
    if (esConflictoDeUnicidad(error)) {
      const guardada = await prisma.consentimiento.findFirst({ where: mismoPermiso })
      if (guardada) return guardada
    }
    throw error
  }
}

/** La fecha de la última baja del contacto en ese canal, de cualquier fuente. */
async function ultimaRevocacion(contactoId: string, canal: Canal, finalidad: Finalidad) {
  const ultima = await prisma.consentimiento.findFirst({
    where: { contacto_id: contactoId, canal, finalidad, revocado_at: { not: null } },
    orderBy: { revocado_at: "desc" },
    select: { revocado_at: true },
  })
  return ultima?.revocado_at ?? null
}

/**
 * Prisma traduce la violación de un índice único a P2002. Se contempla también
 * el 23505 de Postgres por si un índice PARCIAL no se reconociera igual: el
 * precio de equivocarse aquí sería apilar permisos duplicados.
 */
function esConflictoDeUnicidad(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return true
  const meta = (error as { meta?: { code?: string } } | null)?.meta
  return meta?.code === "23505"
}

/** Lo mínimo que necesita `revocarConsentimiento`: el cliente o una `tx`. */
type ClienteConsentimiento = {
  consentimiento: Pick<Prisma.ConsentimientoDelegate, "updateMany" | "create">
  contactoComercial: Pick<Prisma.ContactoComercialDelegate, "findUnique">
}

/**
 * Da de baja un canal. No borra: marca `revocado_at` en todo lo vigente de ese
 * canal, para que quede la constancia de que hubo permiso y de que se retiró.
 *
 * `cliente` permite llamarla dentro de una transacción (lo necesita la baja de
 * un contacto); sin él se comporta igual que siempre.
 *
 * Devuelve cuántas filas se dieron de baja, sumando las del contacto y las que
 * quedaron colgando del lead (0 si no había permiso).
 */
export async function revocarConsentimiento(
  contactoId: string,
  canal: Canal,
  fuente: Fuente = "baja_admin",
  finalidad: Finalidad = "seguimiento_plan",
  cliente: ClienteConsentimiento = prisma,
) {
  const ahora = new Date()
  const { count: delContacto } = await cliente.consentimiento.updateMany({
    where: { contacto_id: contactoId, canal, finalidad, revocado_at: null },
    data: { revocado_at: ahora },
  })

  // Y las del lead que la fusión dejó vigentes y sin contacto. Si no se
  // revocan aquí, una adopción posterior las liga al contacto como permiso
  // vigente: la baja se deshace sola.
  const contacto = await cliente.contactoComercial.findUnique({
    where: { id: contactoId },
    select: { lead_id: true },
  })
  let delLead = 0
  if (contacto?.lead_id) {
    const { count } = await cliente.consentimiento.updateMany({
      where: { lead_id: contacto.lead_id, contacto_id: null, canal, finalidad, revocado_at: null },
      data: { revocado_at: ahora },
    })
    delLead = count
  }

  const count = delContacto + delLead
  if (count > 0) {
    await cliente.consentimiento.create({
      data: {
        contacto_id: contactoId,
        canal,
        finalidad,
        otorgado_at: ahora,
        revocado_at: ahora,
        fuente,
        evidencia: "Baja registrada; se conservan las filas anteriores revocadas.",
      },
    })
  }
  return count
}

/**
 * Pasa al contacto los permisos que se guardaron solo con `lead_id`.
 *
 * Hace falta porque el wizard guarda el permiso ANTES de que exista el
 * contacto (app/api/leads/route.ts) y la promoción de la sesión ocurre
 * después. Sin esto el permiso queda huérfano: `tieneConsentimiento` busca por
 * contacto y responde que no, para un lead que sí aceptó. Falla del lado
 * seguro, pero Lisboa lo trataría como «sin permiso».
 *
 * Fusiona en vez de asignar a ciegas: si el contacto ya tiene un permiso
 * vigente equivalente (mismo canal, finalidad y fuente), la fila del lead se
 * deja como está —ni se edita ni se borra, es constancia— porque reasignarla
 * violaría el índice único parcial. Las filas revocadas sí se adoptan: no
 * compiten con ese índice y su historia pertenece al contacto.
 *
 * Y una fila del lead que quedó vigente pero es ANTERIOR a la última baja del
 * contacto en ese canal se adopta ya REVOCADA, con la fecha de esa baja. Si se
 * adoptara vigente, la baja se desharía sola: el permiso que el cliente
 * retiró volvería a contar. Un permiso posterior a la baja sí es un permiso
 * nuevo y se adopta vigente.
 *
 * Es una sola sentencia atómica a propósito: así dos caminos que liguen el
 * mismo lead a la vez no pueden duplicar nada.
 *
 * Idempotente: volver a llamarla no cambia nada.
 */
export async function adoptarConsentimientosDelLead(
  tx: Prisma.TransactionClient,
  leadId: string,
  contactoId: string,
) {
  const sinAdoptar = await tx.consentimiento.count({
    where: { lead_id: leadId, contacto_id: null },
  })

  // `ultima_baja` es la fecha de la última revocación del contacto en ese canal
  // y finalidad, de cualquier fuente. Si es NULL la comparación da NULL, que
  // cuenta como falso: no hubo baja, así que la fila se adopta vigente.
  const adoptadas = await tx.$executeRaw`
    UPDATE "Consentimiento" c
    SET
      "contacto_id" = ${contactoId},
      "revocado_at" = COALESCE(
        c."revocado_at",
        CASE
          WHEN (
            SELECT MAX(e."revocado_at") FROM "Consentimiento" e
            WHERE e."contacto_id" = ${contactoId}
              AND e."canal" = c."canal"
              AND e."finalidad" = c."finalidad"
          ) >= c."otorgado_at"
          THEN (
            SELECT MAX(e."revocado_at") FROM "Consentimiento" e
            WHERE e."contacto_id" = ${contactoId}
              AND e."canal" = c."canal"
              AND e."finalidad" = c."finalidad"
          )
        END
      )
    WHERE c."lead_id" = ${leadId}
      AND c."contacto_id" IS NULL
      AND (
        -- Ya revocada: se adopta tal cual, es constancia.
        c."revocado_at" IS NOT NULL
        -- Vigente pero anterior a la última baja: se adopta revocada.
        OR (
          SELECT MAX(e."revocado_at") FROM "Consentimiento" e
          WHERE e."contacto_id" = ${contactoId}
            AND e."canal" = c."canal"
            AND e."finalidad" = c."finalidad"
        ) >= c."otorgado_at"
        -- Vigente y sin equivalente vigente del contacto: se adopta vigente.
        OR NOT EXISTS (
          SELECT 1 FROM "Consentimiento" e
          WHERE e."contacto_id" = ${contactoId}
            AND e."canal" = c."canal"
            AND e."finalidad" = c."finalidad"
            AND e."fuente" = c."fuente"
            AND e."revocado_at" IS NULL
        )
      )`

  return { adoptadas, noReasignadas: sinAdoptar - adoptadas }
}

/**
 * Los canales por los que se puede intentar, según lo que haya dado el lead al
 * llenar el wizard.
 *
 * AQUÍ VIVE LA DECISIÓN #8 del plan, y es una decisión del dueño, no del
 * código: la casilla actual («Sí, quiero que me ayuden después con mi plan»)
 * no distingue canal. Se interpreta como correo siempre, y WhatsApp solo si
 * dejó teléfono. Si el abogado dice otra cosa, se cambia esta función y nada
 * más.
 */
export function canalesDeLaCasilla({ telefono }: { telefono?: string | null }): Canal[] {
  return telefono ? ["email", "whatsapp"] : ["email"]
}
