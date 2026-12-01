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
  const finalidad = datos.finalidad ?? "seguimiento_plan"
  const yaEsta = await prisma.consentimiento.findFirst({
    where: {
      canal: datos.canal,
      finalidad,
      fuente: datos.fuente,
      revocado_at: null,
      ...(datos.contacto_id ? { contacto_id: datos.contacto_id } : { lead_id: datos.lead_id ?? undefined }),
    },
  })
  if (yaEsta) return yaEsta

  return prisma.consentimiento.create({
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
}

/**
 * Da de baja un canal. No borra: marca `revocado_at` en todo lo vigente de ese
 * canal, para que quede la constancia de que hubo permiso y de que se retiró.
 *
 * Devuelve cuántas filas se dieron de baja (0 si no había permiso).
 */
export async function revocarConsentimiento(
  contactoId: string,
  canal: Canal,
  fuente: Fuente = "baja_admin",
  finalidad: Finalidad = "seguimiento_plan",
) {
  const ahora = new Date()
  const { count } = await prisma.consentimiento.updateMany({
    where: { contacto_id: contactoId, canal, finalidad, revocado_at: null },
    data: { revocado_at: ahora },
  })
  if (count > 0) {
    await prisma.consentimiento.create({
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
