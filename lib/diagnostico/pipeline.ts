import OpenAI from "openai"
import type { EvidenceItem } from "@/lib/ai/contracts"
import type { FormularioCampos, ClasificacionResult, SintomaResult, DiagnosticFinding, FindingDraft, AccionResult, RedaccionResult, DiagnosticoResult, PresenciaResumen } from "./schemas"
import { SintomasOutputSchema, FindingsDraftOutputSchema, DiagnosticFindingSchema, AccionesOutputSchema, RedaccionSchema } from "./schemas"
import { clasificarNegocio } from "./classifier"
import { validarCoherencia, validarGenericity } from "./guardrails"
import { TONO_BRUJULA } from "@/lib/ai/tono"
import { SYMPTOMS_CATALOG } from "./symptoms-catalog"
import { ACTIONS_CATALOG, getCompatibleActionSegments } from "./actions-catalog"
import { getKnowledgePack, getPromptGuidance } from "./knowledge"
import { buildDiagnosticEvidence, formatEvidenceValue, getPublicEvidenceLabel } from "./evidence"
import { deriveDiagnosticRoute } from "./capabilities-catalog"
import { LLM_MODEL as MODEL, completionParams } from "@/lib/ai/llm"
import { calcularVeredicto, resumirVeredicto } from "@/lib/presencia/veredicto"
import { presenciaDesdeVisita, resumirVisita } from "@/lib/presencia/visita"

const MAX_RETRIES = Number(process.env.DIAGNOSTICO_MAX_RETRIES) || 2
const TIMEOUT_MS = Number(process.env.DIAGNOSTICO_TIMEOUT_MS) || 15000
const TEMPERATURES = {
  sintomas: 0.2,
  hallazgos: 0.2,
  acciones: 0.2,
  redaccion: 0.5,
} as const

function getClient(): OpenAI {
  return new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  })
}

async function llamarLLM(
  systemPrompt: string,
  userPrompt: string,
  temperature: number,
): Promise<string> {
  const client = getClient()
  const response = await client.chat.completions.create({
    ...completionParams(MODEL, { maxTokens: 1000, temperature }),
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
  }, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })

  const content = response.choices[0]?.message?.content
  if (process.env.DIAGNOSTICO_DEBUG) {
    const usage = response.usage
    console.error(`[pipeline:${MODEL}] finish=${response.choices[0]?.finish_reason} in=${usage?.prompt_tokens} out=${usage?.completion_tokens} reasoning=${usage?.completion_tokens_details?.reasoning_tokens ?? 0}\n${content}`)
  }
  if (!content) {
    throw new Error("LLM response is empty")
  }
  return content
}

function parseJson(text: string): unknown {
  const cleaned = text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim()
  return JSON.parse(cleaned)
}

function formatSymptomsList(sintomas: { id: string; nombre: string; descripcion: string }[]): string {
  return sintomas.map((s) => `- ${s.id}: ${s.nombre} — ${s.descripcion}`).join("\n")
}

function buildPublicEvidence(evidence: EvidenceItem[]) {
  return evidence.map((item) => ({
    id: item.id,
    label: getPublicEvidenceLabel(item),
    source: item.source,
    reliability: item.reliability,
  }))
}

function validateSymptomEvidence(sintomas: SintomaResult[], evidence: EvidenceItem[]) {
  const validIds = new Set(evidence.map((item) => item.id))
  const invalidIds = sintomas.flatMap((sintoma) =>
    sintoma.evidenceIds.filter((id) => !validIds.has(id)),
  )

  if (invalidIds.length > 0) {
    throw new Error(`Referencias de evidencia inválidas: ${[...new Set(invalidIds)].join(", ")}`)
  }
}

function getFallbackEvidenceIds(evidence: EvidenceItem[], field: string): string[] {
  const matchingIds = evidence.filter((item) => item.field === field).map((item) => item.id)
  return (matchingIds.length ? matchingIds : evidence.map((item) => item.id)).slice(0, 1)
}

async function llamarLLMSintomas(
  campos: FormularioCampos,
  clasificacion: ClasificacionResult,
  evidence: EvidenceItem[],
  intento: number = 0,
): Promise<SintomaResult[]> {
  const knowledge = getKnowledgePack(clasificacion.industryCode)
  const industrySymptoms = knowledge?.symptoms ?? []
  const guidance = await getPromptGuidance(clasificacion.industryCode, {
    query: `Síntomas: ${campos.dolores_principales.join(", ")}. Industria: ${clasificacion.industryCode}. Herramientas: ${campos.herramientas_actuales.join(", ")}`,
    segmento: clasificacion.segmento,
    etapa: "pipeline_sintomas",
  })

  // Misma cascada de alias que las acciones: el catálogo de síntomas sólo
  // conoce food/retail/servicios/salud/educacion/otro, no los industryCode
  // del clasificador (manufactura, restaurante, servicios_profesionales...).
  const symptomSegments = getCompatibleActionSegments(clasificacion.segmento)
  const combinedSymptoms = [
    ...SYMPTOMS_CATALOG.filter((s) => s.segmentosAplica.some((seg) => symptomSegments.includes(seg))),
    ...industrySymptoms,
  ]
  const respuestasBranch = Object.entries(campos.respuestas_branch ?? {})
    .map(([campo, respuesta]) => `- ${campo}: ${respuesta}`)
    .join("\n") || "- Sin respuestas específicas adicionales"
  const respuestasProfundas = campos.respuestas_ia?.map((respuesta) => `- ${respuesta}`).join("\n")
    || "- Sin respuestas profundas adicionales"
  const presenciaResumen = buildPresenciaResumen(campos)
  const presenciaBloque = campos.visita
    ? `LO QUE VIMOS DESDE FUERA, A MANO:
${resumirVisita(campos.visita)}
Los síntomas relacionados con esto deben citar los evidenceIds visita.* correspondientes; visita.notas es la evidencia más concreta que tenemos.`
    : presenciaResumen && presenciaResumen.key !== "sin_datos"
    ? `LO QUE VIMOS DESDE FUERA (Google Maps y el sitio, verificado por sistema, no declarado por el negocio):
${resumirVeredicto(presenciaResumen)}
Los síntomas relacionados con esto deben citar los evidenceIds google.* / website.* correspondientes.`
    : "PRESENCIA EXTERIOR: no se pudo verificar desde fuera"
  const analisisWeb = campos.website_analysis && !campos.website_analysis.error
    ? `SITIO WEB OBSERVADO (${campos.url_sitio ?? campos.website_analysis.url ?? "URL no disponible"}):\n- Descripción: ${campos.website_analysis.descripcion ?? "No disponible"}\n- Contenido: ${campos.website_analysis.resumen_contenido ?? "No disponible"}\n- Blog: ${campos.website_analysis.tiene_blog ? "Sí" : "No confirmado"}\n- E-commerce: ${campos.website_analysis.tiene_ecommerce ? "Sí" : "No confirmado"}\n- Formulario de contacto: ${campos.website_analysis.tiene_formulario_contacto ? "Sí" : "No confirmado"}\n- Oportunidades observadas: ${campos.website_analysis.oportunidades_mejora?.join(", ") || "No disponible"}`
    : "SITIO WEB: sin observaciones verificables"

  const evidenceContext = evidence
    .map((item) => `- ${item.id} | ${item.source}/${item.reliability} | ${item.field}: ${formatEvidenceValue(item.normalizedValue)}`)
    .join("\n")

  const systemPrompt = `Eres Brújula, y acabas de revisar las respuestas y la presencia exterior de una PYME mexicana.
Recibirás las respuestas de un cuestionario de diagnóstico y una lista de síntomas posibles.
Tu tarea: identificar entre 2 y 5 síntomas de la lista que mejor describen la situación del negocio.
Usa ÚNICAMENTE los sintomaId de la lista SÍNTOMAS DISPONIBLES, copiados tal cual; cualquier otro id se descarta.
Para cada síntoma asigna un score del 1 al 5 según la severidad evidenciada en las respuestas.
Para cada síntoma incluye entre 1 y 3 evidenceIds tomados EXCLUSIVAMENTE de la lista EVIDENCIA DISPONIBLE y una confianza: alta, media o baja.
La confianza debe ser baja si la evidencia es escasa o indirecta.
El campo "evidencia" lo leerá el dueño: una o dos frases, de tú, que digan qué nos contó o qué vimos y qué pasa por eso ("Nos contaste que los pedidos a cocina van por WhatsApp; cuando hay fila, se traspapelan"). Sin códigos internos ni nombres de campo.
Responde ÚNICAMENTE con JSON válido, sin texto adicional, sin bloques de código markdown.

${TONO_BRUJULA}`

  const userPrompt = `INDUSTRIA: ${clasificacion.industryLabel ?? clasificacion.industryCode}${clasificacion.subsector ? ` (${clasificacion.subsector})` : ""}
TAMAÑO: ${campos.tamano_empresa}
HERRAMIENTAS ACTUALES: ${campos.herramientas_actuales.join(", ")}
DOLORES DECLARADOS: ${campos.dolores_principales.join(", ")}
PRESUPUESTO: ${campos.presupuesto}
URGENCIA: ${campos.urgencia}
RESPUESTAS ESPECÍFICAS DEL NEGOCIO:
${respuestasBranch}
RESPUESTAS PROFUNDAS DEL CUESTIONARIO:
${respuestasProfundas}
${analisisWeb}
${presenciaBloque}
EVIDENCIA DISPONIBLE (usa únicamente estos IDs):
${evidenceContext}
SEGMENTO DETECTADO: ${clasificacion.segmento}
MADUREZ DIGITAL: ${clasificacion.madurezDigital}/5

${guidance ? `GUÍA ESPECÍFICA PARA ESTA INDUSTRIA:\n${guidance}\n` : ""}

SÍNTOMAS DISPONIBLES (elige solo de esta lista):
${formatSymptomsList(combinedSymptoms)}

Responde SOLO con un array JSON. Cada elemento: { "sintomaId": string, "score": number (1-5), "evidencia": string, "evidenceIds": [string], "confidence": "alta"|"media"|"baja" }`

  try {
    const text = await llamarLLM(systemPrompt, userPrompt, TEMPERATURES.sintomas)
    const raw = SintomasOutputSchema.parse(parseJson(text))
    // Un id inventado no tiene nombre público ni acciones asociadas: se descarta.
    // Si quedan menos de dos, el intento no sirve y se reintenta.
    const validIds = new Set(combinedSymptoms.map((symptom) => symptom.id))
    const parsed = raw.filter((sintoma) => validIds.has(sintoma.sintomaId))
    if (parsed.length < 2) throw new Error(`Síntomas fuera de catálogo: ${raw.map((s) => s.sintomaId).join(", ")}`)
    validateSymptomEvidence(parsed, evidence)
    return parsed
  } catch (e) {
    if (intento < MAX_RETRIES) {
      return llamarLLMSintomas(campos, clasificacion, evidence, intento + 1)
    }
    throw new Error(`Error en análisis de síntomas tras ${MAX_RETRIES} reintentos: ${e}`)
  }
}

const CONFIDENCE_RANK = { baja: 1, media: 2, alta: 3 } as const

function deriveFindings(drafts: FindingDraft[], sintomas: SintomaResult[]): DiagnosticFinding[] {
  const symptomsById = new Map(sintomas.map((sintoma) => [sintoma.sintomaId, sintoma]))

  return drafts.map((draft, index) => {
    const uniqueSymptomIds = [...new Set(draft.symptomIds)]
    const selectedSymptoms = uniqueSymptomIds.map((id) => symptomsById.get(id))
    if (selectedSymptoms.some((symptom) => !symptom)) {
      const invalidIds = uniqueSymptomIds.filter((id) => !symptomsById.has(id))
      throw new Error(`Referencias de síntomas inválidas en hallazgos: ${invalidIds.join(", ")}`)
    }

    const supportingSymptoms = selectedSymptoms as SintomaResult[]
    const supportConfidence = supportingSymptoms.reduce(
      (lowest, symptom) => CONFIDENCE_RANK[symptom.confidence] < CONFIDENCE_RANK[lowest] ? symptom.confidence : lowest,
      supportingSymptoms[0].confidence,
    )
    const confidence = CONFIDENCE_RANK[draft.confidence] > CONFIDENCE_RANK[supportConfidence]
      ? supportConfidence
      : draft.confidence
    const missingInformation = confidence === "baja" && !draft.missingInformation.length && !draft.contradictions.length
      ? ["Falta información adicional para confirmar este hallazgo con mayor certeza."]
      : draft.missingInformation

    return DiagnosticFindingSchema.parse({
      ...draft,
      id: `finding_${index + 1}`,
      symptomIds: uniqueSymptomIds,
      evidenceIds: [...new Set(supportingSymptoms.flatMap((symptom) => symptom.evidenceIds))],
      severity: Math.max(...supportingSymptoms.map((symptom) => symptom.score)),
      confidence,
      missingInformation,
    })
  })
}

export async function llamarLLMHallazgos(
  sintomas: SintomaResult[],
  intento: number = 0,
  visita?: FormularioCampos["visita"],
): Promise<DiagnosticFinding[]> {
  const systemPrompt = `Eres Brújula: fuiste a ver el negocio de una PYME mexicana y le cuentas al dueño lo que encontraste, convirtiendo síntomas ya validados en hallazgos claros.
Solo puedes basarte en los síntomas entregados. No inventes hechos, métricas, causas, resultados comerciales ni evidencia nueva.
No garantices resultados: el impacto se cuenta como lo que le pasa hoy al negocio y a sus clientes por ese síntoma, con escenas concretas, no con "podría". Si la evidencia es insuficiente, indirecta o contradictoria, decláralo en missingInformation o contradictions y usa confianza baja.
Combina solo síntomas relacionados; produce entre 2 y 3 hallazgos distintos y comprensibles.
Responde ÚNICAMENTE con JSON válido, sin texto adicional ni bloques markdown.

${TONO_BRUJULA}`

  const userPrompt = `${visita ? `${bloqueVisitaBreve(visita)}\n\n` : ""}SÍNTOMAS VALIDADOS (usa exclusivamente estos sintomaId):
${sintomas.map((symptom) => `- ${symptom.sintomaId} | severidad ${symptom.score}/5 | confianza ${symptom.confidence} | evidencia: ${symptom.evidencia} | evidencia disponible: ${symptom.evidenceIds.join(", ")}`).join("\n")}

Responde SOLO con un array JSON de 2 a 3 objetos con esta forma:
{
  "symptomIds": ["uno o más sintomaId existentes"],
  "title": "título corto, de 4 a 9 palabras, que diga qué pasa (ej. 'Los prospectos se te enfrían sin que nadie lo note')",
  "summary": "lo que nos contaste o vimos, con escena concreta, sin hechos nuevos",
  "businessImpact": "qué le pasa hoy al negocio o a sus clientes por eso, sin prometer resultados",
  "confidence": "alta|media|baja",
  "missingInformation": ["dato que convendría conocer para confirmarlo"],
  "contradictions": ["posible contradicción entre los síntomas, si existe"]
}`

  try {
    const text = await llamarLLM(systemPrompt, userPrompt, TEMPERATURES.hallazgos)
    const drafts = FindingsDraftOutputSchema.parse(parseJson(text))
    return deriveFindings(drafts, sintomas)
  } catch (error) {
    if (intento < MAX_RETRIES) {
      return llamarLLMHallazgos(sintomas, intento + 1, visita)
    }
    throw new Error(`Error al generar hallazgos tras ${MAX_RETRIES} reintentos: ${error}`)
  }
}

function generarHallazgosFallback(sintomas: SintomaResult[]): DiagnosticFinding[] {
  return sintomas.slice(0, 3).map((sintoma, index) => DiagnosticFindingSchema.parse({
    id: `finding_${index + 1}`,
    symptomIds: [sintoma.sintomaId],
    evidenceIds: sintoma.evidenceIds,
    severity: sintoma.score,
    title: `Atender ${sintoma.sintomaId.replaceAll("_", " ")}`,
    summary: sintoma.evidencia,
    businessImpact: "Puede consumir capacidad operativa o dificultar el seguimiento; falta medir el impacto exacto en el negocio.",
    confidence: sintoma.confidence,
    missingInformation: sintoma.confidence === "baja"
      ? ["Falta información adicional para confirmar este hallazgo con mayor certeza."]
      : [],
    contradictions: [],
  }))
}

async function llamarLLMAcciones(
  campos: FormularioCampos,
  clasificacion: ClasificacionResult,
  sintomas: SintomaResult[],
  intento: number = 0,
  erroresPrevios: string[] = [],
): Promise<AccionResult[]> {
  const knowledge = getKnowledgePack(clasificacion.industryCode)
  const industryActions = knowledge?.actions ?? []
  const guidance = await getPromptGuidance(clasificacion.industryCode, {
    query: `Acciones para: ${clasificacion.industryCode}. Síntomas: ${sintomas.map((s) => s.sintomaId).join(", ")}. Presupuesto: ${campos.presupuesto}. Madurez: ${clasificacion.madurezDigital}/5`,
    segmento: clasificacion.segmento,
    etapa: "pipeline_acciones",
  })

  const compatibleSegments = getCompatibleActionSegments(clasificacion.segmento)
  const accionesBase = ACTIONS_CATALOG.filter(
    (a) =>
      a.segmentosAplica.some((segmento) => compatibleSegments.includes(segmento)) &&
      clasificacion.madurezDigital >= a.madurezMinima &&
      clasificacion.madurezDigital <= a.madurezMaxima,
  )

  const accionesDisponibles = [...accionesBase, ...industryActions]

  const systemPrompt = `Eres un consultor de digitalización para PYMEs mexicanas con presupuesto limitado.
Recibirás el perfil del negocio, sus síntomas detectados y un catálogo de acciones disponibles.
Tu tarea: seleccionar exactamente 3 acciones del catálogo, ordenadas por prioridad (1 = más urgente).
Considera el presupuesto disponible, la madurez digital actual y el impacto esperado.
Responde ÚNICAMENTE con JSON válido, sin texto adicional, sin bloques de código markdown.
No inventes acciones fuera del catálogo.`

  const userPrompt = `PERFIL:
- Industria: ${clasificacion.industryLabel ?? clasificacion.industryCode}${clasificacion.subsector ? ` (${clasificacion.subsector})` : ""}
- Segmento: ${clasificacion.segmento}
- Madurez digital: ${clasificacion.madurezDigital}/5
- Perfil de riesgo: ${clasificacion.perfilRiesgo}
- Presupuesto: ${campos.presupuesto}
- Urgencia: ${campos.urgencia}

${guidance ? `GUÍA ESPECÍFICA PARA ESTA INDUSTRIA:\n${guidance}\n` : ""}

SÍNTOMAS DETECTADOS:
${sintomas.map((s) => `- ${s.sintomaId} (score: ${s.score}): ${s.evidencia}`).join("\n")}

ACCIONES DISPONIBLES:
${accionesDisponibles.map((a) => `- ${a.id}: ${a.titulo} | presupuesto: ${a.presupuestoRequerido} | impacto: ${a.impacto}`).join("\n")}

${erroresPrevios.length ? `LA SELECCIÓN ANTERIOR FUE RECHAZADA. Corrige todos estos errores:\n${erroresPrevios.map((error) => `- ${error}`).join("\n")}\n\n` : ""}Responde SOLO con un array JSON de exactamente 3 objetos. Cada objeto: { "accionId": string, "prioridad": 1|2|3, "justificacion": string }`

  let acciones: AccionResult[]
  try {
    const text = await llamarLLM(systemPrompt, userPrompt, TEMPERATURES.acciones)
    acciones = AccionesOutputSchema.parse(parseJson(text))
  } catch (e) {
    if (intento < MAX_RETRIES) {
      return llamarLLMAcciones(campos, clasificacion, sintomas, intento + 1, erroresPrevios)
    }
    throw new Error(`Error en selección de acciones tras ${MAX_RETRIES} reintentos: ${e}`)
  }

  const coherencia = validarCoherencia(clasificacion, sintomas, acciones)
  if (coherencia.valido) {
    return acciones
  }
  if (intento < MAX_RETRIES) {
    return llamarLLMAcciones(campos, clasificacion, sintomas, intento + 1, coherencia.errores)
  }
  throw new Error(`Acciones incoherentes tras ${MAX_RETRIES} reintentos: ${coherencia.errores.join("; ")}`)
}

export async function llamarLLMRedaccion(
  clasificacion: ClasificacionResult,
  sintomas: SintomaResult[],
  acciones: AccionResult[],
  intento: number = 0,
  erroresPrevios: string[] = [],
  visita?: FormularioCampos["visita"],
): Promise<RedaccionResult> {

  const systemPrompt = `Eres Brújula: fuiste a ver el negocio de una PYME mexicana y ahora le cuentas al dueño, en su mesa, lo que encontraste.
Recibirás un diagnóstico estructurado en formato JSON.
Tu tarea: convertirlo en un diagnóstico en español de a pie, como se lo dirías en persona.
Responde ÚNICAMENTE con JSON válido, sin texto adicional, sin bloques de código markdown.
No tomes decisiones nuevas — solo comunica lo que ya está en el JSON de entrada.
El resumen no repite el nivel de madurez ni el riesgo con esas palabras: arranca con lo más concreto que vimos y cierra con lo que eso le cuesta hoy.
Cada paso del plan lleva una "medida": cómo sabrá el dueño, en dos a cuatro semanas, si el paso funcionó. Es algo que él mismo pueda contar o ver sin comprar nada: mensajes de clientes que quedaron sin contestar en la semana, reservas que llegaron por Maps, veces que cobró distinto por el mismo trabajo. Una sola frase, con lo que va a contar, cuándo y hacia dónde tiene que moverse ("menos compras urgentes que esta semana", "ninguna reserva sin contestar el mismo día"); no basta con decir que tendrá una lista o un reporte. Prohibido en la medida: porcentajes, "KPI", "conversión", "ROI", "métrica" y cifras que no salgan del diagnóstico.

${TONO_BRUJULA}`

  const userPrompt = `Convierte este diagnóstico estructurado en un diagnóstico narrativo en español sencillo:
${visita ? `\n${bloqueVisitaBreve(visita)}\nEl resumen abre con UNA frase que retome la tarjeta ("Cuando te visitamos en la expo…", "Como te dijimos en tu stand…") y luego conecta con lo que nos contó; sigue valiendo el límite de 60 palabras.\n` : ""}
INDUSTRIA: ${clasificacion.industryLabel ?? clasificacion.industryCode}${clasificacion.subsector ? ` (${clasificacion.subsector})` : ""}

CLASIFICACIÓN:
- Madurez digital: ${clasificacion.madurezDigital}/5
- Perfil de riesgo: ${clasificacion.perfilRiesgo}

SÍNTOMAS:
${sintomas.map((s) => `- ${s.sintomaId} (severidad: ${s.score}/5): ${s.evidencia}`).join("\n")}

PLAN DE ACCIÓN:
${acciones.map((a) => `- Prioridad ${a.prioridad}: ${a.accionId} — ${a.justificacion}`).join("\n")}

${erroresPrevios.length ? `LA REDACCIÓN ANTERIOR FUE RECHAZADA. Corrige todos estos errores sin cambiar los síntomas ni las acciones aprobadas:\n${erroresPrevios.map((error) => `- ${error}`).join("\n")}\n\n` : ""}Responde SOLO con JSON con este formato:
{
  "resumen": "máx 60 palabras y nunca más de 400 caracteres, en la voz de Brújula",
  "sintomasPrincipales": ["exactamente 3 frases cortas que digan qué pasa, no el nombre del síntoma", "frase 2", "frase 3"],
  "planDeAccion": [
    { "paso": "título en imperativo, de 3 a 8 palabras", "descripcion": "qué hacer exactamente y por qué primero, en dos o tres frases", "urgencia": "inmediata/corto/largo", "medida": "una frase: qué va a contar o ver el dueño, y cuándo, para saber que funcionó" }
  ],
  "scoreTexto": "Tu negocio está en nivel X de 5"
}`

  let redaccion: RedaccionResult
  try {
    const text = await llamarLLM(systemPrompt, userPrompt, TEMPERATURES.redaccion)
    redaccion = RedaccionSchema.parse(parseJson(text))
  } catch (e) {
    if (intento < MAX_RETRIES) {
      return llamarLLMRedaccion(clasificacion, sintomas, acciones, intento + 1, erroresPrevios, visita)
    }
    throw new Error(`Error en redacción tras ${MAX_RETRIES} reintentos: ${e}`)
  }

  const genericity = validarGenericity(clasificacion, redaccion.resumen, redaccion.sintomasPrincipales)
  const errores = [...genericity.errores, ...validarMedidas(redaccion.planDeAccion)]
  if (errores.length === 0) {
    return redaccion
  }
  if (intento < MAX_RETRIES) {
    return llamarLLMRedaccion(clasificacion, sintomas, acciones, intento + 1, errores, visita)
  }
  throw new Error(`Redacción genérica o incompatible tras ${MAX_RETRIES} reintentos: ${errores.join("; ")}`)
}

const MEDIDA_PROHIBIDA = /%|\bkpi\b|conversi[oó]n|\broi\b|m[eé]trica/i

/**
 * La medida es lo que la landing promete como "cómo sabrás si funcionó": el
 * schema la deja opcional por los diagnósticos guardados, pero a la redacción
 * nueva no se le acepta un paso sin ella ni una que hable en porcentajes.
 */
function validarMedidas(plan: RedaccionResult["planDeAccion"]): string[] {
  const errores: string[] = []
  plan.forEach((paso, i) => {
    const medida = paso.medida?.trim() ?? ""
    if (!medida) {
      errores.push(`El paso ${i + 1} ("${paso.paso}") no trae "medida": di qué va a contar o ver el dueño para saber que funcionó.`)
    } else if (MEDIDA_PROHIBIDA.test(medida)) {
      errores.push(`La medida del paso ${i + 1} usa porcentajes o lenguaje de tablero ("${medida}"); cámbiala por algo que el dueño cuente o vea él mismo.`)
    }
  })
  return errores
}

/**
 * Recordatorio corto para los prompts que no reciben el cuestionario completo
 * (hallazgos y redacción): que ya hablamos con este dueño en persona.
 */
function bloqueVisitaBreve(visita: NonNullable<FormularioCampos["visita"]>): string {
  return `CONTEXTO: Brújula ya visitó este negocio («${visita.negocio}») en persona y le entregó una tarjeta con el veredicto "${visita.veredicto_titulo}" y estos puntos: ${visita.hallazgos.slice(0, 4).join(" / ")}. Retoma esa conversación: no presentes lo de la tarjeta como novedad, conéctalo con lo que ahora nos contó desde dentro.`
}

function buildPresenciaResumen(campos: FormularioCampos): PresenciaResumen | undefined {
  // La revisión a mano manda: es más rica y ya está en manos del dueño.
  if (campos.visita) return presenciaDesdeVisita(campos.visita)
  const veredicto = calcularVeredicto({
    presencia: campos.presencia,
    website: campos.website_analysis,
    url_sitio: campos.url_sitio,
  })
  if (!veredicto) return undefined
  return {
    ...veredicto,
    nombre_negocio: campos.presencia?.nombre_negocio ?? campos.nombre_negocio,
    ciudad: campos.presencia?.ciudad ?? campos.ciudad,
    maps_url: campos.presencia?.google.maps_url,
    consultado_at: campos.presencia?.consultado_at,
  }
}

function buildWebsiteContext(campos: FormularioCampos) {
  if (!campos.url_sitio) {
    return {
      status: "not_provided" as const,
      message: "Este diagnóstico se basa en tus respuestas; no analizamos un sitio web.",
    }
  }
  if (campos.website_analysis?.error) {
    return {
      status: "unavailable" as const,
      message: "No pudimos verificar el sitio web indicado; este diagnóstico se basa en tus respuestas.",
    }
  }
  return {
    status: "analyzed" as const,
    message: "También incorporamos observaciones verificables de tu sitio web.",
  }
}

// DEBT-008: AccionesOutputSchema exige exactamente 3 acciones (.length(3)),
// así que el fallback no puede devolver menos. `getCompatibleActionSegments`
// ya incluye alias de industria y cascada de tamaño hacia "micro" (donde el
// catálogo cubre las 6 categorías), así que en la práctica siempre hay al
// menos 3 acciones coherentes con el segmento real. Si el filtro de
// madurez es demasiado estricto se relaja primero dentro del mismo
// conjunto de segmentos compatibles, sin llegar a ignorar el segmento —
// eso mantendría la coherencia que exige validarCoherencia() más adelante.
function generarAccionesFallback(clasificacion: ClasificacionResult): AccionResult[] {
  const compatibleSegments = getCompatibleActionSegments(clasificacion.segmento)

  const bySegmentAndMadurez = ACTIONS_CATALOG.filter(
    (accion) => accion.segmentosAplica.some((segmento) => compatibleSegments.includes(segmento))
      && clasificacion.madurezDigital >= accion.madurezMinima
      && clasificacion.madurezDigital <= accion.madurezMaxima,
  )

  const bySegmentOnly = ACTIONS_CATALOG.filter(
    (accion) => accion.segmentosAplica.some((segmento) => compatibleSegments.includes(segmento)),
  )

  const compatibles = (bySegmentAndMadurez.length >= 3 ? bySegmentAndMadurez : bySegmentOnly).slice(0, 3)

  if (compatibles.length !== 3) {
    // No debería alcanzarse: getCompatibleActionSegments cae en cascada
    // hasta "micro", que el catálogo cubre para toda industria conocida.
    // Si esto se dispara, es una brecha nueva de cobertura del catálogo,
    // no un problema del segmento actual — se registra para revisión.
    throw new Error(`No existen tres acciones fallback compatibles para el segmento ${clasificacion.segmento} (posible brecha nueva de cobertura en actions-catalog.ts)`)
  }

  return compatibles.map((accion, index) => ({
    accionId: accion.id,
    prioridad: (index + 1) as 1 | 2 | 3,
    justificacion: `Paso compatible con tu nivel actual para ${accion.titulo.toLowerCase()}.`,
  }))
}

function generarFallback(campos: FormularioCampos, evidence: EvidenceItem[]): DiagnosticoResult {
  const clasificacion = clasificarNegocio(campos)
  const knowledge = getKnowledgePack(clasificacion.industryCode)
  const fb = knowledge?.fallbackDiagnosis
  const fallbackEvidence = evidence.length ? evidence : buildDiagnosticEvidence(campos)
  const fallbackSintomas: SintomaResult[] = [
    {
      sintomaId: "procesos_manuales",
      score: 3,
      evidencia: "Tus herramientas actuales indican que varios procesos todavía requieren trabajo manual.",
      evidenceIds: getFallbackEvidenceIds(fallbackEvidence, "herramientas_actuales"),
      confidence: "media",
    },
    {
      sintomaId: "sin_metricas",
      score: 2,
      evidencia: "Aún falta medir de forma consistente los resultados de la operación.",
      evidenceIds: getFallbackEvidenceIds(fallbackEvidence, "dolores_principales"),
      confidence: "baja",
    },
  ]
  const fallbackFindings = generarHallazgosFallback(fallbackSintomas)
  const fallbackRoute = deriveDiagnosticRoute(fallbackFindings, clasificacion)

  const fallback: DiagnosticoResult = {
    clasificacion,
    websiteContext: buildWebsiteContext(campos),
    presencia: buildPresenciaResumen(campos),
    evidence: buildPublicEvidence(fallbackEvidence),
    sintomas: fallbackSintomas,
    findings: fallbackFindings,
    ...fallbackRoute,
    acciones: generarAccionesFallback(clasificacion),
    redaccion: {
      resumen: fb?.texto ?? "No pudimos analizar todos los detalles, pero basándonos en tu perfil, estos son los primeros pasos recomendados.",
      sintomasPrincipales: [
        "Tus procesos son mayormente manuales",
        "No hay medición de resultados clave",
        "La comunicación con clientes necesita organizarse",
      ],
      planDeAccion: fb
        ? [
            { paso: "Primer mes", descripcion: fb.plan.dia_30, urgencia: "inmediata" },
            { paso: "Segundo mes", descripcion: fb.plan.dia_60, urgencia: "corto" },
            { paso: "Tercer mes", descripcion: fb.plan.dia_90, urgencia: "largo" },
          ]
        : [
            {
              paso: "Separa los mensajes de clientes de los personales",
              descripcion: "Abre un WhatsApp Business solo para el negocio y contesta desde ahí. Así nada de un cliente se pierde entre lo demás.",
              urgencia: "inmediata",
              medida: "Al cierre de la semana, cuenta cuántos mensajes de clientes llevan más de un día sin respuesta. La meta es cero.",
            },
            {
              paso: "Pon a tu equipo a contestar contigo",
              descripcion: "Decide quién contesta y a qué hora cuando tú no puedes. Escríbanlo y péguenlo donde todos lo vean.",
              urgencia: "corto",
              medida: "En dos semanas, revisa cuántos mensajes contestó alguien que no fueras tú.",
            },
            {
              paso: "Apunta qué haces a mano cada día",
              descripcion: "Durante una semana anota cada cosa que copias, cuentas o buscas a mano. Lo que más se repita es lo primero que conviene quitar.",
              urgencia: "largo",
              medida: "Al terminar la semana tendrás la lista; sabrás que sirvió cuando quites la primera tarea de ahí.",
            },
          ],
      scoreTexto: `Tu negocio está en nivel ${clasificacion.madurezDigital} de 5 de madurez digital`,
    },
  }

  validateSymptomEvidence(fallback.sintomas, fallbackEvidence)
  const coherencia = validarCoherencia(fallback.clasificacion, fallback.sintomas, fallback.acciones)
  const genericity = validarGenericity(
    fallback.clasificacion,
    fallback.redaccion.resumen,
    fallback.redaccion.sintomasPrincipales,
  )
  if (!coherencia.valido || !genericity.valido) {
    throw new Error(`No existe fallback seguro: ${[...coherencia.errores, ...genericity.errores].join("; ")}`)
  }

  return fallback
}

export async function ejecutarPipelineDiagnostico(
  campos: FormularioCampos,
  onProgress?: (paso: number, total: number, descripcion: string) => void,
  evidence: EvidenceItem[] = buildDiagnosticEvidence(campos),
): Promise<DiagnosticoResult> {
  const startTime = Date.now()

  try {
    onProgress?.(1, 7, "Clasificando tu negocio")
    const clasificacion = clasificarNegocio(campos)

    onProgress?.(2, 7, "Analizando síntomas digitales")
    const sintomas = await llamarLLMSintomas(campos, clasificacion, evidence)

    onProgress?.(3, 7, "Identificando hallazgos prioritarios")
    const findings = await llamarLLMHallazgos(sintomas, 0, campos.visita)

    onProgress?.(4, 7, "Definiendo tu ruta de mejora")
    const route = deriveDiagnosticRoute(findings, clasificacion)

    onProgress?.(5, 7, "Seleccionando acciones recomendadas")
    const acciones = await llamarLLMAcciones(campos, clasificacion, sintomas)

    onProgress?.(6, 7, "Validando coherencia del diagnóstico")
    const coherencia = validarCoherencia(clasificacion, sintomas, acciones)
    if (!coherencia.valido) {
      throw new Error(`Acciones incoherentes después de validación: ${coherencia.errores.join("; ")}`)
    }

    onProgress?.(7, 7, "Redactando tu diagnóstico personalizado")
    const redaccion = await llamarLLMRedaccion(clasificacion, sintomas, acciones, 0, [], campos.visita)

    const duration = Date.now() - startTime
    console.log(`Pipeline completado en ${duration}ms`)

    return {
      clasificacion,
      websiteContext: buildWebsiteContext(campos),
      presencia: buildPresenciaResumen(campos),
      evidence: buildPublicEvidence(evidence),
      sintomas,
      findings,
      ...route,
      acciones,
      redaccion,
    }
  } catch (error) {
    console.error("Error en pipeline, usando fallback:", error)
    return generarFallback(campos, evidence)
  }
}
