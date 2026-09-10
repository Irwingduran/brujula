import type { EvidenceItem, PresenciaAnalysis, WebsiteAnalysis } from "@/lib/ai/contracts"

/**
 * Evidencia "observada" de presencia exterior: lo que Google y el HTML del
 * sitio dicen del negocio, sin que el usuario lo declare. Se comparte entre
 * el guardado del lead (lib/formulario/evidence.ts) y el fallback del stream
 * (lib/diagnostico/evidence.ts) para que los ids coincidan en ambos caminos.
 */
export function buildPresenciaEvidence(
  presencia: PresenciaAnalysis | null | undefined,
  website: WebsiteAnalysis | null | undefined,
  collectedAt: string,
): EvidenceItem[] {
  const evidence: EvidenceItem[] = []
  const google = presencia?.google

  if (google && google.status !== "no_disponible") {
    const at = presencia?.consultado_at ?? collectedAt
    const observed = (id: string, field: string, value: unknown, metadata?: Record<string, unknown>): EvidenceItem => ({
      id,
      source: "google_business",
      field,
      rawValue: value,
      normalizedValue: value,
      reliability: "observed",
      collectedAt: at,
      metadata,
    })

    evidence.push(
      observed("google.listing", "ficha_google", google.status === "encontrado", {
        consulta: `${presencia?.nombre_negocio} ${presencia?.ciudad}`,
        nombre_ficha: google.nombre_ficha,
        maps_url: google.maps_url,
      }),
    )

    if (google.status === "encontrado") {
      evidence.push(observed("google.reviews", "resenas_google", google.total_resenas ?? 0))
      if (typeof google.rating === "number") evidence.push(observed("google.rating", "calificacion_google", google.rating))
      if (google.resena_reciente !== null && google.resena_reciente !== undefined) {
        evidence.push(observed("google.recent_review", "resena_reciente", google.resena_reciente, { ultima: google.ultima_resena_at }))
      }
      const faltan = [
        !google.telefono && "teléfono",
        !google.tiene_horario && "horario",
        !google.tiene_fotos && "fotos",
        !google.categoria && "categoría",
      ].filter((x): x is string => Boolean(x))
      evidence.push(observed("google.listing_complete", "ficha_completa", faltan.length === 0, { faltan }))
    }

    const busqueda = presencia?.busqueda
    if (busqueda && busqueda.aparece !== null) {
      evidence.push(
        observed("google.visibility", "aparece_por_giro", busqueda.aparece, {
          consulta: busqueda.consulta,
          posicion: busqueda.posicion,
          competidores: busqueda.competidores.map((c) => c.nombre),
        }),
      )
    }
  }

  const senales = website && !website.error ? website.senales : undefined
  if (senales) {
    const observed = (id: string, field: string, value: unknown): EvidenceItem => ({
      id,
      source: "website",
      field,
      rawValue: value,
      normalizedValue: value,
      reliability: "observed",
      collectedAt,
    })
    evidence.push(observed("website.contact", "contacto_inmediato", Boolean(senales.contacto_inmediato || website?.tiene_formulario_contacto)))
    evidence.push(observed("website.tracking", "mide_visitas", Boolean(senales.mide)))
    if (senales.https === false) evidence.push(observed("website.https", "https", false))
    if (senales.viewport_movil === false) evidence.push(observed("website.mobile", "preparado_movil", false))
    if (senales.anio_visible) evidence.push(observed("website.year", "anio_visible", senales.anio_visible))
  }

  return evidence
}

/** Etiquetas públicas para los ids de arriba (se usan en getPublicEvidenceLabel). */
export const PRESENCIA_EVIDENCE_LABELS: Record<string, string> = {
  ficha_google: "Ficha en Google Maps encontrada",
  resenas_google: "Reseñas en Google",
  calificacion_google: "Calificación en Google",
  resena_reciente: "Reseña en los últimos 3 meses",
  ficha_completa: "Ficha de Google completa",
  aparece_por_giro: "Aparece al buscar lo que vende",
  contacto_inmediato: "Contacto inmediato en el sitio",
  mide_visitas: "El sitio mide visitas",
  https: "Sitio con https",
  preparado_movil: "Sitio preparado para celular",
  anio_visible: "Año visible en el sitio",
}
