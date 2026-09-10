import type { PresenciaAnalysis, PresenciaGoogle } from "@/lib/ai/contracts"

/**
 * Cliente mínimo de Google Places API (New) para la "presencia exterior":
 * busca el negocio como lo haría un cliente nuevo (nombre + ciudad) y luego
 * como alguien que no conoce el nombre (lo que vende + ciudad).
 *
 * Sin GOOGLE_PLACES_API_KEY el módulo devuelve `status: "no_disponible"` y el
 * diagnóstico sale exactamente como antes: nunca bloquea el wizard.
 */

const PLACES_ENDPOINT = "https://places.googleapis.com/v1/places:searchText"
const TIMEOUT_MS = 6_000
const RECENT_REVIEW_DAYS = 90

// El field mask define el SKU que cobra Google: la búsqueda del negocio pide
// reseñas y detalles (Enterprise + Atmosphere); la de competidores sólo lo
// básico (Pro) para mantenerla barata.
const FIELDS_NEGOCIO = [
  "places.id",
  "places.displayName",
  "places.googleMapsUri",
  "places.rating",
  "places.userRatingCount",
  "places.nationalPhoneNumber",
  "places.internationalPhoneNumber",
  "places.websiteUri",
  "places.formattedAddress",
  "places.regularOpeningHours",
  "places.photos",
  "places.primaryTypeDisplayName",
  "places.businessStatus",
  "places.reviews",
].join(",")

const FIELDS_COMPETIDORES = ["places.id", "places.displayName", "places.rating", "places.userRatingCount"].join(",")

interface PlaceResult {
  id?: string
  displayName?: { text?: string }
  googleMapsUri?: string
  rating?: number
  userRatingCount?: number
  nationalPhoneNumber?: string
  internationalPhoneNumber?: string
  websiteUri?: string
  formattedAddress?: string
  regularOpeningHours?: { periods?: unknown[] }
  photos?: unknown[]
  primaryTypeDisplayName?: { text?: string }
  businessStatus?: string
  reviews?: { publishTime?: string }[]
}

export function placesEnabled(): boolean {
  return Boolean(process.env.GOOGLE_PLACES_API_KEY)
}

async function searchText(textQuery: string, fieldMask: string, maxResultCount: number): Promise<PlaceResult[]> {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY
  if (!apiKey) return []
  const response = await fetch(PLACES_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": apiKey,
      "X-Goog-FieldMask": fieldMask,
    },
    body: JSON.stringify({ textQuery, languageCode: "es", regionCode: "MX", maxResultCount }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) {
    const detail = await response.text().catch(() => "")
    throw new Error(`Places ${response.status}: ${detail.slice(0, 200)}`)
  }
  const data = (await response.json()) as { places?: PlaceResult[] }
  return data.places ?? []
}

const normalize = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()

/**
 * Places devuelve lo "más relevante" para el texto, no necesariamente el
 * negocio. Se acepta el primer resultado cuyo nombre comparta la mayoría de
 * las palabras significativas con el nombre buscado.
 */
function matchPlace(places: PlaceResult[], nombre: string): PlaceResult | null {
  const wanted = normalize(nombre).split(" ").filter((w) => w.length > 2)
  if (wanted.length === 0) return places[0] ?? null
  for (const place of places) {
    const candidate = normalize(place.displayName?.text ?? "")
    const hits = wanted.filter((w) => candidate.includes(w)).length
    if (hits >= Math.ceil(wanted.length / 2)) return place
  }
  return null
}

function toGoogle(place: PlaceResult | null, now: Date): PresenciaGoogle {
  if (!place) return { status: "no_encontrado" }
  const reviewDates = (place.reviews ?? [])
    .map((r) => (r.publishTime ? new Date(r.publishTime) : null))
    .filter((d): d is Date => Boolean(d && !Number.isNaN(d.getTime())))
    .sort((a, b) => b.getTime() - a.getTime())
  const latest = reviewDates[0]
  const recentCutoff = now.getTime() - RECENT_REVIEW_DAYS * 24 * 60 * 60 * 1000
  // Google sólo devuelve hasta 5 reseñas "destacadas": si ninguna es
  // reciente y el negocio tiene más de 5, no se puede afirmar con certeza.
  const total = place.userRatingCount ?? 0
  const resena_reciente = latest
    ? latest.getTime() >= recentCutoff
      ? true
      : total <= 5
        ? false
        : null
    : total === 0
      ? false
      : null

  return {
    status: "encontrado",
    place_id: place.id,
    nombre_ficha: place.displayName?.text,
    maps_url: place.googleMapsUri,
    rating: place.rating,
    total_resenas: total,
    resena_reciente,
    ultima_resena_at: latest?.toISOString(),
    telefono: place.nationalPhoneNumber ?? place.internationalPhoneNumber,
    sitio_ficha: place.websiteUri,
    direccion: place.formattedAddress,
    tiene_horario: Boolean(place.regularOpeningHours?.periods?.length),
    tiene_fotos: Boolean(place.photos?.length),
    categoria: place.primaryTypeDisplayName?.text,
    abierto: place.businessStatus ? place.businessStatus === "OPERATIONAL" : undefined,
  }
}

export interface PresenciaInput {
  nombre_negocio: string
  ciudad: string
  que_vende?: string
}

export async function analizarPresencia(input: PresenciaInput, now = new Date()): Promise<PresenciaAnalysis> {
  const base = {
    consultado_at: now.toISOString(),
    nombre_negocio: input.nombre_negocio,
    ciudad: input.ciudad,
    que_vende: input.que_vende,
  }
  if (!placesEnabled()) {
    return { ...base, google: { status: "no_disponible" } }
  }

  try {
    const [porNombre, porVenta] = await Promise.all([
      searchText(`${input.nombre_negocio} ${input.ciudad}`, FIELDS_NEGOCIO, 5),
      input.que_vende
        ? searchText(`${input.que_vende} en ${input.ciudad}`, FIELDS_COMPETIDORES, 10).catch((error) => {
            console.warn("Presencia: búsqueda por giro falló", error)
            return null
          })
        : Promise.resolve(null),
    ])

    const place = matchPlace(porNombre, input.nombre_negocio)
    const google = toGoogle(place, now)

    let busqueda: PresenciaAnalysis["busqueda"]
    if (input.que_vende && porVenta) {
      const posicion = place?.id ? porVenta.findIndex((p) => p.id === place.id) : -1
      busqueda = {
        consulta: `${input.que_vende} en ${input.ciudad}`,
        aparece: porVenta.length === 0 ? null : posicion >= 0,
        posicion: posicion >= 0 ? posicion + 1 : undefined,
        competidores: porVenta
          .filter((p) => p.id !== place?.id)
          .slice(0, 3)
          .map((p) => ({
            nombre: p.displayName?.text ?? "Competidor",
            rating: p.rating,
            total_resenas: p.userRatingCount,
          })),
      }
    }

    return { ...base, google, busqueda }
  } catch (error) {
    console.error("Presencia: error consultando Places", error)
    return {
      ...base,
      google: { status: "no_disponible" },
      error: error instanceof Error ? error.message : "Error consultando Google",
    }
  }
}
