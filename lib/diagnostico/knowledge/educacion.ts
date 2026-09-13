import type { KnowledgePack, KnowledgeSymptom, KnowledgeAction } from "./types"

const symptoms: KnowledgeSymptom[] = [
  {
    id: "ed_inscripciones_manuales",
    nombre: "Inscripciones en papel o Excel",
    descripcion: "El proceso de inscripción se hace a mano o en hojas de cálculo sueltas, sin formulario digital.",
    categoria: "operaciones",
    industryOnly: true,
  },
  {
    id: "ed_cobranza_dispersa",
    nombre: "Cobro de colegiaturas sin sistema",
    descripcion: "Los pagos de mensualidades se registran de forma dispersa, se pierde el rastro de quién debe y desde cuándo.",
    categoria: "datos",
    industryOnly: true,
  },
  {
    id: "ed_sin_plataforma_alumnos",
    nombre: "Sin plataforma para alumnos",
    descripcion: "No hay un lugar digital donde los alumnos vean material, tareas o calificaciones, todo se envía suelto.",
    categoria: "operaciones",
    industryOnly: true,
  },
  {
    id: "ed_comunicacion_fragmentada_padres",
    nombre: "Comunicación con padres fragmentada",
    descripcion: "Avisos y dudas se manejan en grupos de WhatsApp sueltos por salón, sin canal oficial ni respaldo.",
    categoria: "operaciones",
    industryOnly: true,
  },
  {
    id: "ed_sin_seguimiento_prospectos",
    nombre: "Prospectos sin seguimiento",
    descripcion: "Quien pregunta por inscribirse no recibe seguimiento estructurado, se pierde el interés inicial.",
    categoria: "captacion",
    industryOnly: true,
  },
  {
    id: "ed_desercion_sin_medir",
    nombre: "Deserción sin medir",
    descripcion: "No se da seguimiento a cuántos alumnos abandonan ni se detectan señales de riesgo a tiempo.",
    categoria: "retencion",
    industryOnly: true,
  },
  {
    id: "ed_contenido_no_actualizado",
    nombre: "Material de cursos desactualizado",
    descripcion: "El contenido de clases o cursos no se revisa ni actualiza de forma periódica.",
    categoria: "operaciones",
    industryOnly: true,
  },
  {
    id: "ed_sin_encuestas_satisfaccion",
    nombre: "Sin medición de satisfacción",
    descripcion: "No se pregunta a alumnos ni padres de familia qué tan satisfechos están con el servicio.",
    categoria: "retencion",
    industryOnly: true,
  },
  {
    id: "ed_dependencia_temporada",
    nombre: "Inscripciones concentradas en pocas fechas",
    descripcion: "La captación de alumnos nuevos solo pasa en temporada de inscripción, sin estrategia el resto del año.",
    categoria: "captacion",
    industryOnly: true,
  },
  {
    id: "ed_certificados_manuales",
    nombre: "Certificados y constancias hechos a mano",
    descripcion: "Cada certificado o constancia se genera uno por uno manualmente, consumiendo tiempo administrativo.",
    categoria: "operaciones",
    industryOnly: true,
  },
]

const actions: KnowledgeAction[] = [
  {
    id: "ed_formulario_inscripcion",
    titulo: "Implementar formulario digital de inscripción",
    descripcion: "Formulario en línea que captura los datos del alumno y automatiza el registro, sin papeleo manual.",
    presupuestoRequerido: "bajo",
    impacto: "rapido",
    industryOnly: true,
  },
  {
    id: "ed_sistema_cobranza",
    titulo: "Implementar sistema de cobranza con recordatorios",
    descripcion: "Configurar recordatorios automáticos de pago antes y después de la fecha límite de colegiatura.",
    presupuestoRequerido: "bajo",
    impacto: "rapido",
    industryOnly: true,
  },
  {
    id: "ed_plataforma_lms",
    titulo: "Implementar plataforma de gestión de alumnos",
    descripcion: "Usar un LMS básico (Google Classroom, Moodle o similar) para material, tareas y calificaciones en un solo lugar.",
    presupuestoRequerido: "bajo",
    impacto: "mediano_plazo",
    industryOnly: true,
  },
  {
    id: "ed_canal_comunicacion_oficial",
    titulo: "Crear canal oficial de comunicación",
    descripcion: "WhatsApp Business o app institucional como único canal oficial de avisos, separado de los grupos informales.",
    presupuestoRequerido: "bajo",
    impacto: "rapido",
    industryOnly: true,
  },
  {
    id: "ed_seguimiento_prospectos",
    titulo: "Automatizar el seguimiento de prospectos",
    descripcion: "Configurar mensajes automáticos de seguimiento a quien pregunta por inscribirse y no completa el proceso.",
    presupuestoRequerido: "bajo",
    impacto: "mediano_plazo",
    industryOnly: true,
  },
  {
    id: "ed_medir_desercion",
    titulo: "Medir deserción y detectar riesgo temprano",
    descripcion: "Registrar bajas con su motivo y dar seguimiento a señales tempranas como inasistencias o pagos atrasados.",
    presupuestoRequerido: "bajo",
    impacto: "mediano_plazo",
    industryOnly: true,
  },
  {
    id: "ed_encuesta_satisfaccion_edu",
    titulo: "Implementar encuesta de satisfacción",
    descripcion: "Enviar una encuesta corta al final de cada periodo a alumnos o padres para detectar problemas a tiempo.",
    presupuestoRequerido: "bajo",
    impacto: "rapido",
    industryOnly: true,
  },
  {
    id: "ed_generar_certificados_digital",
    titulo: "Automatizar certificados y constancias",
    descripcion: "Usar una plantilla automatizada que genere certificados con los datos del alumno sin hacerlos uno por uno.",
    presupuestoRequerido: "bajo",
    impacto: "rapido",
    industryOnly: true,
  },
  {
    id: "ed_estrategia_captacion_continua",
    titulo: "Crear estrategia de captación durante todo el año",
    descripcion: "Publicar contenido y campañas fuera de temporada de inscripción para no depender solo de fechas límite.",
    presupuestoRequerido: "bajo",
    impacto: "largo_plazo",
    industryOnly: true,
  },
]

export const EDUCACION_PACK: KnowledgePack = {
  industryCode: "educacion",
  industryLabel: "Educación / Capacitación",

  subsectors: {
    escuela_basica: "Escuela / Educación básica",
    capacitacion_corporativa: "Capacitación corporativa",
    cursos_online: "Cursos en línea",
    academia_idiomas: "Academia de idiomas",
    guarderia: "Guardería / Estancia infantil",
    universidad_privada: "Universidad / Educación superior privada",
    otro: "Otro servicio educativo",
  },

  diagnosticFocus: [
    "Inscripciones y captación de alumnos",
    "Cobranza de colegiaturas",
    "Plataforma y contenido para alumnos",
    "Comunicación con padres y alumnos",
    "Retención y deserción",
    "Administración de certificados y constancias",
  ],

  promptGuidance: `Este negocio es de EDUCACIÓN / CAPACITACIÓN (escuela, academia, cursos en línea, capacitación corporativa, guardería, etc.).
NO trates este negocio como un comercio o restaurante. NO menciones "menú", "inventario de productos" ni "punto de venta".

DATOS DISPONIBLES en respuestas_branch (úsalos para personalizar):
- tipo_institucion: tipo de institución (escuela, academia, cursos_online, capacitacion, guarderia)
- como_gestionas_inscripciones: cómo gestiona inscripciones (papel, excel, formulario_digital)
- como_cobras_colegiaturas: cómo cobra mensualidades (efectivo, transferencia, plataforma, mixto)
- tienes_plataforma_alumnos: si tiene plataforma digital para alumnos
- como_comunicas_padres: cómo se comunica con padres o alumnos (whatsapp_grupos, canal_oficial, app)
- Si mide la deserción de alumnos
- Si da seguimiento a prospectos interesados en inscribirse

Enfócate en:
- Cómo gestionan inscripciones y captan alumnos nuevos (usa como_gestionas_inscripciones)
- Cómo cobran colegiaturas y dan seguimiento a pagos atrasados (usa como_cobras_colegiaturas)
- Si tienen plataforma digital para contenido y calificaciones (usa tienes_plataforma_alumnos)
- Comunicación con padres y alumnos (usa como_comunicas_padres)
- Retención: deserción, satisfacción y seguimiento a alumnos en riesgo
- Administración: certificados, constancias y procesos repetitivos`,

  maturityDimensions: [
    {
      nombre: "Inscripciones y captación",
      descripcion: "Proceso de inscripción y seguimiento a prospectos",
      niveles: [
        "Inscripción en papel, sin seguimiento a prospectos",
        "Excel con seguimiento manual esporádico",
        "Formulario digital sin automatización",
        "Formulario digital con seguimiento automático de prospectos",
        "Embudo de captación activo todo el año con métricas",
      ],
    },
    {
      nombre: "Cobranza y administración",
      descripcion: "Gestión de pagos y trámites administrativos",
      niveles: [
        "Cobro y registro manual sin control de atrasos",
        "Excel con seguimiento manual de pagos",
        "Sistema de cobranza con recordatorios básicos",
        "Cobranza automatizada con reportes de morosidad",
        "Sistema integrado de cobranza, inscripción y certificados",
      ],
    },
    {
      nombre: "Plataforma y comunicación",
      descripcion: "Herramientas digitales para alumnos y padres",
      niveles: [
        "Todo en papel o grupos de WhatsApp informales",
        "Grupos de WhatsApp con algo de organización",
        "Canal oficial de comunicación (WhatsApp Business o similar)",
        "Plataforma LMS básica con material y calificaciones",
        "Plataforma completa integrada con comunicación y seguimiento",
      ],
    },
  ],

  benchmarks: [
    {
      metrica: "Tasa de deserción anual",
      valor: "8-15%",
      descripcion: "Porcentaje de alumnos que abandonan durante el ciclo en instituciones educativas PYME",
    },
    {
      metrica: "Costo por prospecto inscrito",
      valor: "$360-1,080 MXN",
      descripcion: "Costo promedio de captación por cada alumno que se inscribe",
    },
    {
      metrica: "Tasa de conversión de prospecto a inscrito",
      valor: "20-35%",
      descripcion: "Porcentaje de interesados que completan el proceso de inscripción",
    },
    {
      metrica: "Colegiatura promedio",
      valor: "$1,800-5,400 MXN/mes",
      descripcion: "Mensualidad promedio en instituciones educativas privadas PYME",
    },
    {
      metrica: "Tasa de morosidad",
      valor: "10-20%",
      descripcion: "Porcentaje de colegiaturas que se pagan fuera de tiempo",
    },
  ],


  symptoms,
  actions,

  fallbackDiagnosis: {
    texto:
      "Tu institución tiene oportunidades claras para simplificar inscripciones, ordenar la cobranza y dar mejor seguimiento a tus alumnos y prospectos. Con herramientas digitales básicas puedes reducir la carga administrativa y retener más alumnos.",
    beneficios: [
      "Reduce la carga administrativa con inscripciones y certificados digitales",
      "Cobra más ordenado con recordatorios automáticos de pago",
      "Detecta a tiempo a los alumnos en riesgo de abandonar",
    ],
    sugerencia:
      "Empieza por registrar en un solo lugar quién ha pagado y quién no este mes. Ese dato solo te va a dar claridad sobre cuánto estás dejando de cobrar por falta de seguimiento.",
    plan: {
      dia_30: "Implementa formulario digital de inscripción y un canal oficial de comunicación",
      dia_60: "Configura recordatorios automáticos de cobranza y mide tu tasa de deserción",
      dia_90: "Implementa una plataforma básica para alumnos y automatiza certificados",
    },
  },
}
