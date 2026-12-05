// ============================
// Lead Generation System Types
// ============================

export type PipelineStage =
  | "wizard_completado"
  | "email_enviado"
  | "llamada_solicitada"
  | "llamada_agendada"
  | "cerrado"
  | "archivado"

export type LeadSegment = "HOT" | "WARM" | "COLD"

export type Urgency = "inmediata" | "1_3_meses" | "3_6_meses" | "solo_explorando"

export type BudgetRange =
  | "menos_500"
  | "500_1500"
  | "1500_3000"
  | "3000_plus"
  | "no_definido"

export type CompanySize =
  | "solo"
  | "2_5"
  | "6_15"
  | "16_50"
  | "50_plus"

export type PainPoint =
  | "procesos_manuales"
  | "falta_visibilidad"
  | "ventas_estancadas"
  | "presencia_online"
  | "sin_trazabilidad"
  | "atencion_cliente"
  | "otro"

export type CurrentTool =
  | "whatsapp"
  | "excel"
  | "crm_basico"
  | "redes_sociales"
  | "email_manual"
  | "nada"
  | "otro"

// ============================
// Wizard Data (form state)
// ============================

import type { NormalizedAnswer, WebsiteAnalysis, PresenciaAnalysis, DevelopmentPlan } from "@/lib/ai/contracts"
export type { NormalizedAnswer, WebsiteAnalysis, PresenciaAnalysis } from "@/lib/ai/contracts"

export interface WizardStep1Data {
  nombre: string
  industria: string
  industria_otra?: string
  tamano_empresa: CompanySize
  dolores_principales: PainPoint[]
  dolor_otro?: string
  herramientas_actuales: CurrentTool[]
  herramienta_otra?: string
  url_sitio?: string 
  website_analysis?: WebsiteAnalysis 
  // Presencia exterior (opcional): cómo lo encuentra un cliente nuevo
  nombre_negocio?: string
  ciudad?: string
  que_vende?: string
  presencia?: PresenciaAnalysis
}

export interface WizardStep2Data {
  // Proyección de texto para consumidores legacy; las respuestas múltiples
  // completas se guardan en respuestas_normalizadas.
  respuestas_branch: Record<string, string>
  respuestas_normalizadas: NormalizedAnswer[]
  email: string
  // FORM-010: versión de los textos de privacidad que mostró el paso 2 y
  // casilla «quiero que me ayuden después». Ausentes en borradores de antes
  // de la casilla, para que el servidor no confunda "sin constancia" con "no".
  privacidad_version?: string
  pide_seguimiento?: boolean
}
export interface WizardStep3Data {
  respuestas_ia: string[]
  respuestas_normalizadas: NormalizedAnswer[]
  // Presupuesto y urgencia se preguntan al cierre del paso 3, no antes:
  // pedir dinero de entrada espanta a quien todavía no ha visto nada. No
  // pueden esperar al paso 4 porque el pipeline los necesita para el perfil
  // de riesgo y para filtrar las acciones por lo que el negocio puede pagar.
  presupuesto: BudgetRange
  urgencia: Urgency
}

export interface AIQuestionOption {
  value: string
  label: string
}

export interface AIQuestion {
  id: string
  question: string
  options: AIQuestionOption[]
  answerMode: "single" | "multiple"
  exclusiveOptions: string[]
}

export interface AIQuestionsResponse {
  questions: AIQuestion[]
  hasMoreQuestions: boolean
}

export interface WizardData {
  step1: WizardStep1Data | null
  step2: WizardStep2Data | null
  step3: WizardStep3Data | null
}

// ============================
// Scoring
// ============================

export interface ScoreBreakdown {
  presupuesto: number       // max 30
  urgencia: number          // max 25
  tamano_empresa: number    // max 20
  claridad_problema: number // max 15
  industria_fit: number     // max 10
  total: number             // max 100
  segmento: LeadSegment
}

// ============================
// Diagnosis
// ============================

export interface DiagnosisResult {
  patron_negocio: string
  riesgo_principal: string
  cambio_clave: string
  plan_90_dias: {
    mes_1: string
    mes_2: string
    mes_3: string
  }
  // Legacy fields for backward compat with stored data
  titulo_servicio?: string
  descripcion?: string
  diagnostico_texto?: string
  roi_estimado?: string
  precio_rango?: string
  beneficios?: string[]
  siguiente_paso?: string
  plan_30_60_90?: {
    dia_30: string
    dia_60: string
    dia_90: string
  }
}

export interface AIDiagnosisResult {
  patron_negocio: string
  riesgo_principal: string
  cambio_clave: string
  plan_90_dias: {
    mes_1: string
    mes_2: string
    mes_3: string
  }

  // ─── [ADMIN] — Campos legacy del CRM (opcional) ───
  titulo_servicio?: string
  descripcion?: string
  resumen_personalizado?: string
  tiempo_ahorro?: string
  pasos_accion?: string[]
  diagnostico_ejecutivo?: string
  prioridades_inmediatas?: string[]
  dato_industria?: string
  diagnostico_texto?: string
  beneficios?: string[]
  sugerencia_mejora?: string
  plan_30_60_90?: {
    dia_30: string
    dia_60: string
    dia_90: string
  }

  hallazgos_web?: {
    fortalezas: string[]
    brechas_criticas: string[]
    recomendaciones_tecnicas: string[]
  }
}

// ============================
// Professional Briefing (for pre-meet preparation)
// ============================

export interface ProfessionalBriefing {
  // Quick summary (2 min read)
  resumen_rapido: string

  // Prospect profile
  perfil: {
    tipo_decision_maker: string
    madurez_digital: "baja" | "media" | "alta"
    señales_compra: string[]
    riesgos: string[]
  }

  // Website analysis for professional (only if URL provided)
  analisis_web_para_profesional?: {
    estado_actual: string
    oportunidades_quick_win: string[]
    brechas_vs_competencia: string
    recomendacion_tecnica: string
  }

  // Talking points for the meeting
  puntos_conversacion: {
    abrir_con: string
    profundizar: string[]
    no_mencionar: string[]
    cerrar_con: string
  }

  // Suggested proposal
  propuesta_sugerida: {
    servicio_primario: string
    servicios_adicionales: string[]
    rango_precio_sugerido: string
    timeline_implementacion: string
    roi_argumento: string
  }

  // Metadata
  generado_at: string
}

// ============================
// Lead (full model)
// ============================

/** Lo que el admin ve de una validación de Estocolmo en el detalle del lead. */
export interface ValidacionResumen {
  id: string
  estado: string
  created_at: string
  enviado_at: string | null
  recibido_at: string | null
  publicado_at: string | null
  revisado_at: string | null
  revision_comentario: string | null
  errores: string[]
  version_catalogo: number
  duracion_s: number | null
  resultado: {
    veredicto?: string
    motivoEspera?: string
    componentes?: { componente: string; estado: string; accionSugerida?: string | null }[]
  } | null
}

export interface Lead {
  id: string
  created_at: string
  // Contact
  nombre: string
  email: string
  telefono?: string | null // DATA-012: opcional, capturado tras ver el resultado
  // Business
  industria: string
  tamano_empresa: CompanySize
  dolores_principales: PainPoint[]
  herramientas_actuales: CurrentTool[]
  descripcion_problema: string
  // Qualification
  presupuesto: BudgetRange
  urgencia: Urgency
  respuestas_branch: Record<string, string>
  respuestas_ia: string[]
  // Generated
  diagnostico: DiagnosisResult | null
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  diagnostico_ia: AIDiagnosisResult | any | null
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  briefing_profesional: ProfessionalBriefing | any | null
  // Escrito por /api/ai/dev-plan; solo lo lee el admin. Puede ser el
  // fallback estático de esa ruta, que cumple el mismo schema.
  plan_desarrollo?: DevelopmentPlan | null
  score: ScoreBreakdown | null
  url_sitio?: string
  website_analisis?: WebsiteAnalysis | null
  // Origen / atribución (?cupon=, ?v=, ?ref=)
  origen?: string | null
  cupon?: string | null
  visita_codigo?: string | null
  // Privacidad (FORM-010): NULL en leads anteriores, sin constancia
  aviso_version?: string | null
  consentimiento_seguimiento_at?: string | null
  // Pipeline
  segmento: LeadSegment
  estado_pipeline: PipelineStage
  contacto_comercial?: { id: string; etapa: string; siguiente_accion: string | null; siguiente_fecha: string | null } | null
  // Validaciones de Estocolmo (conciliación interno vs externo), la más nueva primero.
  validaciones?: ValidacionResumen[]
  llamada_solicitada_at?: string | null
  llamada_confirmada_at?: string | null
  llamada_agendada_at: string | null
  enlace_reunion?: string | null
  reunion_notificado_at?: string | null
  ultima_actividad_at: string
  notas_freelancer: string
}

// ============================
// Branching (Step 2 dynamic fields)
// ============================

export interface BranchField {
  id: string
  label: string
  type: "text" | "textarea" | "select" | "multiselect"
  placeholder?: string
  options?: { value: string; label: string }[]
  // Se declara por value para no depender de copy o etiquetas traducibles.
  exclusiveOptions?: string[]
}

export interface BranchConfig {
  pain?: PainPoint
  title: string
  fields: BranchField[]
  industries?: string[]
}
