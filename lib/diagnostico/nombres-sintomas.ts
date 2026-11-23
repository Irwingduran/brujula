import { SYMPTOMS_CATALOG } from "@/lib/diagnostico/symptoms-catalog"
import { getAllKnowledgePacks } from "@/lib/diagnostico/knowledge"

/**
 * Nombre y descripción legibles de CUALQUIER síntoma: los del catálogo base
 * más los de industria de los knowledge packs (rs_*, rt_*, …), que es de
 * donde salen componentes como rs_control_mermas en el resultado del
 * validador. Un id desconocido cae a su forma «humanizada» para no imprimir
 * guiones bajos en la página del dueño.
 */
const NOMBRES = (() => {
  const m = new Map<string, { nombre: string; descripcion: string }>()
  for (const pack of Object.values(getAllKnowledgePacks())) {
    for (const s of pack.symptoms) m.set(s.id, { nombre: s.nombre, descripcion: s.descripcion })
  }
  // El catálogo base pisa a los packs: es el vocabulario oficial.
  for (const s of SYMPTOMS_CATALOG) m.set(s.id, { nombre: s.nombre, descripcion: s.descripcion })
  return m
})()

export function sintomaLegible(id: string): { nombre: string; descripcion: string | null } {
  const s = NOMBRES.get(id)
  if (s) return s
  const nombre = id.replace(/^[a-z]{2}_/, "").replaceAll("_", " ")
  return { nombre: nombre.charAt(0).toUpperCase() + nombre.slice(1), descripcion: null }
}

/**
 * El fraseo en POSITIVO para lo que salió sano: el nombre de un síntoma es
 * una carencia («Sin reseñas en línea») y junto a una palomita verde se lee
 * al revés. Cubre los componentes observables desde fuera, que son los
 * únicos que pueden venir sanos del validador.
 */
const EN_POSITIVO: Record<string, string> = {
  sin_presencia_digital: "Tienes dónde te encuentren: sitio o ficha de Google",
  sin_redes_sociales: "Redes sociales activas",
  presencia_desactualizada: "Tu presencia está al día",
  sin_google_business: "Tu ficha de Google funciona",
  sin_resenas: "Tienes reseñas en línea",
  reputacion_no_gestionada: "Tu reputación está atendida",
  publicidad_sin_medicion: "Tu publicidad se puede medir",
  sin_metricas: "Tu sitio mide resultados",
  comunicacion_fragmentada: "Tus canales de contacto están ordenados",
  sin_embudo_ventas: "El camino para comprarte está claro",
}

export function sanoEnPositivo(id: string): string {
  return EN_POSITIVO[id] ?? `${sintomaLegible(id).nombre}: sin señales de problema`
}
