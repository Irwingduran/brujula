import type {
  ClasificacionResult,
  DiagnosticFinding,
  PublicRecommendation,
  RequiredCapability,
  SuccessMetric,
} from "./schemas"

interface CapabilityDefinition {
  id: string
  name: string
  description: string
  symptomIds: string[]
  keywords: string[]
  objective: string
  actions: string[]
  prerequisites: string[]
  alternatives: string[]
  notRecommendedYet: string[]
  metricName: string
}

/**
 * Lo que el negocio necesita poder hacer, en la voz de Brújula: los textos
 * se muestran tal cual en el resultado ("Qué hacer", "Todavía no", "Cómo
 * sabrás si funcionó") y en el correo. `symptomIds` y `keywords` sólo sirven
 * para emparejar con los hallazgos; no cambian la redacción.
 */
export const CAPABILITIES_CATALOG: CapabilityDefinition[] = [
  {
    id: "centralizar_clientes",
    name: "Tener a tus clientes y prospectos en un solo lugar",
    description: "Que cada contacto, lo que le has dicho y quién lo atiende esté en un solo sitio, no en tu cabeza ni en un chat.",
    symptomIds: ["sin_crm", "comunicacion_fragmentada"],
    keywords: ["crm", "clientes", "prospectos", "excel", "correo", "whatsapp"],
    objective: "Que cualquiera del equipo sepa en qué va cada cliente sin preguntarte.",
    actions: ["Arma una ficha por cliente y prospecto: nombre, qué pidió, siguiente paso.", "Pasa ahí los contactos que hoy están activos.", "Decide quién le da seguimiento a cada uno."],
    prerequisites: ["Tener a la mano tu lista de contactos actual."],
    alternatives: ["Una hoja compartida con esas columnas basta para empezar.", "Un CRM sencillo cuando la lista ya se use a diario."],
    notRecommendedYet: ["Un CRM con automatizaciones: hoy sumaría costo sin resolver el seguimiento básico."],
    metricName: "Cuántos contactos activos tienen escrito su siguiente paso",
  },
  {
    id: "seguimiento_postservicio",
    name: "Dar seguimiento antes y después de vender",
    description: "Que el prospecto reciba respuesta y el cliente vuelva a saber de ti, sin depender de que te acuerdes.",
    symptomIds: ["sin_seguimiento_postventa", "sin_embudo_ventas", "sin_programa_fidelidad"],
    keywords: ["seguimiento", "postservicio", "postventa", "recurren", "fuga", "clientes"],
    objective: "Que ningún prospecto se enfríe porque nadie le volvió a escribir.",
    actions: ["Decide cuándo vuelves a escribirle a cada prospecto y a cada cliente.", "Ponte un recordatorio por cada contacto pendiente.", "Una vez a la semana revisa a quién no le has contestado."],
    prerequisites: ["Tener los contactos en un solo lugar y saber quién atiende a cada uno."],
    alternatives: ["Un calendario compartido y dos o tres mensajes ya escritos.", "Recordatorios automáticos cuando el hábito manual ya funcione."],
    notRecommendedYet: ["Mensajes automáticos en masa: primero hay que probar el seguimiento a mano."],
    metricName: "Cuántos contactos recibieron seguimiento el día que tocaba",
  },
  {
    id: "medir_tiempo_costos",
    name: "Saber cuánto te cuesta de verdad cada trabajo",
    description: "Cuántas horas y cuánto dinero se va en cada proyecto, para cotizar con números y no de memoria.",
    symptomIds: ["procesos_manuales", "decision_por_intuicion"],
    keywords: ["horas", "tiempo", "costos", "rentabilidad", "factura", "estimados"],
    objective: "Comparar lo que calculaste con lo que de verdad te llevó cada trabajo.",
    actions: ["Durante dos semanas apunta horas y gastos de cada trabajo.", "Al cerrar cada uno, compara lo que cotizaste con lo que te costó.", "Antes de volver a cotizar, revisa los que se te fueron más."],
    prerequisites: ["Tener la lista de trabajos o servicios que traes ahora."],
    alternatives: ["Una hoja sencilla por trabajo es suficiente.", "Una app para registrar tiempo cuando ya tengas el hábito de apuntar."],
    notRecommendedYet: ["Conectar sistemas de finanzas: sin los números básicos no hay qué conectar."],
    metricName: "Cuántos trabajos tienen su tiempo real apuntado y comparado con la cotización",
  },
  {
    id: "estandarizar_operacion",
    name: "Cotizar y entregar siempre igual",
    description: "Que lo que haces cada semana tenga pasos claros, para que salga igual sin importar quién lo haga.",
    symptomIds: ["procesos_manuales", "comunicacion_fragmentada"],
    keywords: ["cotiza", "propuesta", "manual", "proceso", "desde_cero", "agenda"],
    objective: "Dejar de armar cada cotización y cada entrega desde cero.",
    actions: ["Escribe los pasos del servicio que más vendes.", "Arma una plantilla de cotización y úsala en la siguiente.", "Antes de entregar, pasa una lista de verificación."],
    prerequisites: ["Elegir un solo servicio, el más frecuente, para empezar."],
    alternatives: ["Plantillas y una lista de verificación compartidas.", "Automatizar sólo cuando el paso a paso ya se cumpla a mano."],
    notRecommendedYet: ["Automatizar algo que todavía cambia en cada caso."],
    metricName: "Cuántas entregas salieron siguiendo la plantilla y la lista",
  },
  {
    id: "captacion_visibilidad",
    name: "Que te encuentren clientes que no te conocen",
    description: "Estar donde te buscan, con lo que vendes y cómo contactarte claro, y saber de dónde llega cada cliente nuevo.",
    symptomIds: ["sin_presencia_digital", "sin_redes_sociales", "presencia_desactualizada", "sin_google_business", "dependencia_boca_a_boca"],
    keywords: ["referidos", "visibilidad", "presencia", "google", "captación", "canales"],
    objective: "Que lleguen clientes que nadie te recomendó.",
    actions: ["Elige un solo canal para empezar, el que use tu tipo de cliente.", "Pon al día lo básico: qué vendes, dónde estás, cómo escribirte.", "Apunta de dónde llegó cada prospecto nuevo."],
    prerequisites: ["Tener claro qué vendes y por dónde quieres que te escriban."],
    alternatives: ["Tu ficha de Google Maps completa o una página de una sola pantalla.", "Contenido o anuncios cuando ya sepas de dónde llega cada prospecto."],
    notRecommendedYet: ["Pagar anuncios sin apuntar quién llega ni quién compra."],
    metricName: "Cuántos prospectos nuevos llegaron y por dónde",
  },
  {
    id: "medir_conversion_desempeno",
    name: "Saber cuántos preguntan y cuántos compran",
    description: "Llevar la cuenta de quién llega, en qué va y si cerró, para decidir con números y no con la sensación de la semana.",
    symptomIds: ["sin_metricas", "decision_por_intuicion", "publicidad_sin_medicion", "sin_embudo_ventas"],
    keywords: ["métricas", "medición", "conversión", "resultados", "intuición", "ads"],
    objective: "Ver en un vistazo cuántos entraron, cuántos avanzaron y cuántos cerraron.",
    actions: ["Apunta de cada prospecto: de dónde llegó, en qué va y en qué terminó.", "Revisa esa lista una vez a la semana.", "Elige un solo número que vigilar por cada canal."],
    prerequisites: ["Tener etapas mínimas (preguntó, cotizó, cerró) y los contactos en un solo lugar."],
    alternatives: ["Una tabla sencilla en una hoja compartida.", "Un tablero conectado cuando la tabla ya se llene sin fallar."],
    notRecommendedYet: ["Metas numéricas o tableros grandes cuando todavía no sabes cuántos preguntan al mes."],
    metricName: "Cuántos prospectos tienen apuntado de dónde llegaron, en qué van y cómo terminaron",
  },
]

/**
 * Definición vigente por id, para que un diagnóstico guardado con la redacción
 * anterior del catálogo se muestre con la de hoy (los ids no han cambiado).
 */
export function getCapabilityDefinition(id: string): CapabilityDefinition | undefined {
  return CAPABILITIES_CATALOG.find((definition) => definition.id === id)
}

function levelForMaturity(maturity: number): RequiredCapability["level"] {
  if (maturity <= 2) return "inicial"
  if (maturity <= 3) return "consolidacion"
  return "escalable"
}

export function deriveDiagnosticRoute(
  findings: DiagnosticFinding[],
  clasificacion: ClasificacionResult,
): Pick<{ capabilities: RequiredCapability[]; recommendations: PublicRecommendation[]; metrics: SuccessMetric[] }, "capabilities" | "recommendations" | "metrics"> {
  const ranked = CAPABILITIES_CATALOG.map((definition) => {
    const matchingFindings = findings.filter((finding) => {
      const text = `${finding.title} ${finding.summary} ${finding.businessImpact} ${finding.symptomIds.join(" ")}`.toLowerCase()
      return finding.symptomIds.some((id) => definition.symptomIds.includes(id))
        || definition.keywords.some((keyword) => text.includes(keyword))
    })
    return { definition, findings: matchingFindings, score: matchingFindings.reduce((sum, finding) => sum + finding.severity, 0) }
  }).filter((candidate) => candidate.score > 0)

  const selected = (ranked.length ? ranked : CAPABILITIES_CATALOG.slice(0, 1).map((definition) => ({ definition, findings: [findings[0]], score: findings[0].severity })))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)

  const capabilities = selected.map(({ definition, findings: relatedFindings }, index) => ({
    id: definition.id,
    name: definition.name,
    description: definition.description,
    findingIds: relatedFindings.map((finding) => finding.id),
    priority: (index + 1) as 1 | 2 | 3,
    level: levelForMaturity(clasificacion.madurezDigital),
  }))

  const metrics = selected.map(({ definition, findings: relatedFindings }, index) => ({
    id: `metric_${definition.id}`,
    name: definition.metricName,
    baselineStatus: "por_medir" as const,
    reviewHorizon: index === 0 ? "30_dias" as const : index === 1 ? "60_dias" as const : "90_dias" as const,
    sourceEvidenceIds: [...new Set(relatedFindings.flatMap((finding) => finding.evidenceIds))],
  }))

  const recommendations = selected.map(({ definition, findings: relatedFindings }, index) => ({
    id: `recommendation_${definition.id}`,
    capabilityIds: [definition.id],
    findingIds: relatedFindings.map((finding) => finding.id),
    title: definition.name,
    objective: definition.objective,
    actions: definition.actions,
    rationale: `Responde a ${relatedFindings.map((finding) => finding.title).join(" y ")}.`,
    horizon: index === 0 ? "ahora" as const : index === 1 ? "despues" as const : "cuando_haya_evidencia" as const,
    complexity: clasificacion.madurezDigital <= 2 ? "baja" as const : "media" as const,
    prerequisites: definition.prerequisites,
    alternatives: definition.alternatives,
    notRecommendedYet: definition.notRecommendedYet,
    metricIds: [`metric_${definition.id}`],
  }))

  return { capabilities, recommendations, metrics }
}
