import { INDUSTRIES } from "@/lib/constants"

/**
 * Valores con los que arranca el paso 1 cuando el dueño llega desde el enlace
 * de su propia visita. Son sólo los campos que la revisión por fuera ya sabe;
 * lo de adentro (tamaño, dolores, herramientas, presupuesto, urgencia) sigue
 * preguntándose, porque es justo lo que no se puede ver desde fuera.
 *
 * No pisa nada: en `Step1Business` se consume como `data?.x ?? precarga?.x`,
 * así que un borrador a medias siempre gana. Y no se persiste en el borrador
 * ni en la sesión hasta que el dueño envía el paso: si sólo abre el enlace y
 * se va, no deja un borrador que no escribió.
 */

export interface PrecargaVisita {
  nombre_negocio?: string
  ciudad?: string
  que_vende?: string
  url_sitio?: string
  industria?: string
}

/** Los topes del esquema del wizard (WizardStep1Schema), más cortos que los de la visita. */
const TOPES = { nombre_negocio: 120, ciudad: 80, que_vende: 120 } as const

const recortar = (v: string | null | undefined, max: number) => {
  const limpio = v?.trim()
  return limpio ? limpio.slice(0, max) : undefined
}

/** El wizard exige URL absoluta; la de la visita puede venir sin esquema. */
const urlAbsoluta = (v: string | null | undefined) => {
  const limpio = v?.trim()
  if (!limpio) return undefined
  try {
    const u = new URL(limpio)
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : undefined
  } catch {
    return undefined
  }
}

/**
 * `giro` es texto libre (lo que escribió el dueño o encontró el agente) e
 * `industria` es un select de valores fijos. Sólo se precarga con coincidencia
 * exacta: mandarlo a "otra" arrastraría al diagnóstico un texto que no es una
 * industria, y eso es peor que dejar el campo vacío. Cuando la visita nació de
 * un wizard, `giro` salió de `industria` y coincide solo.
 */
const industriaDe = (giro: string | null | undefined) => {
  const limpio = giro?.trim().toLowerCase()
  if (!limpio) return undefined
  // "otra" se queda fuera: el esquema exige `industria_otra` junto con ella y
  // la visita no tiene de dónde sacarla, así que fallaría al enviar el paso.
  if (limpio === "otra") return undefined
  return INDUSTRIES.some((i) => i.value === limpio) ? limpio : undefined
}

export function precargaDesdeVisita(visita: {
  negocio: string
  ciudad: string | null
  vende: string | null
  url: string | null
  giro: string | null
}): PrecargaVisita {
  const precarga: PrecargaVisita = {
    nombre_negocio: recortar(visita.negocio, TOPES.nombre_negocio),
    ciudad: recortar(visita.ciudad, TOPES.ciudad),
    que_vende: recortar(visita.vende, TOPES.que_vende),
    url_sitio: urlAbsoluta(visita.url),
    industria: industriaDe(visita.giro),
  }
  // Sin campos útiles no vale la pena pasar un objeto vacío hasta el cliente.
  return Object.fromEntries(Object.entries(precarga).filter(([, v]) => v !== undefined)) as PrecargaVisita
}
