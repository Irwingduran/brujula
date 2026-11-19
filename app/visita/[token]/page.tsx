import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { resolvePublicResultAccess } from "@/lib/public-result-access"
import { PublicacionV1 } from "@/components/visita/publicacion-v1"
import type { VisitaPublicada } from "@/lib/visitas/publicar"

/**
 * Diagnóstico de una visita por fuera, para el negocio revisado.
 *
 * La autoridad es el token opaco de la URL, igual que en /resultado: no hay
 * sesión y nada se identifica por id adivinable. Sirve el documento congelado
 * (`publicado_json`) tal cual, sin recalcular, para que un enlace mandado hace
 * meses siga diciendo lo que el negocio leyó.
 *
 * `noindex` a propósito: el negocio nunca pidió que esto fuera público, sólo
 * que se le pudiera compartir.
 */

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
}

export default async function VisitaPublica({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const acceso = await resolvePublicResultAccess(token)

  // Un token puede apuntar a un lead (resultado del wizard) o a una visita;
  // esta página sólo sirve visitas.
  const visita = acceso?.visita_externa
  if (!visita) notFound()

  const doc = visita.publicado_json as unknown as VisitaPublicada | null
  if (!doc) notFound()

  // El documento elige su renderizador por el número de versión que lleva
  // dentro. Cuando el diseño cambie de forma incompatible se escribe un
  // renderizador nuevo y éste se queda sirviendo los enlaces viejos.
  // `codigo_corto` va aparte del documento a propósito: es contexto vivo para
  // armar el enlace al wizard (`?v=`), no contenido congelado del diagnóstico.
  switch (doc.version) {
    case 1:
      return <PublicacionV1 doc={doc} codigoCorto={visita.codigo_corto} token={token} />
    default:
      notFound()
  }
}
