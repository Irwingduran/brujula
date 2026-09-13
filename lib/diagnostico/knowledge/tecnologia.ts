import type { KnowledgePack, KnowledgeSymptom, KnowledgeAction } from "./types"

const symptoms: KnowledgeSymptom[] = [
  {
    id: "tc_churn_sin_medir",
    nombre: "Cancelaciones sin medir ni dar seguimiento",
    descripcion: "No sabe cuántos clientes cancela cada mes ni por qué, se entera cuando ya se fueron.",
    categoria: "datos",
    industryOnly: true,
  },
  {
    id: "tc_soporte_desorganizado",
    nombre: "Soporte técnico sin sistema de tickets",
    descripcion: "Las dudas y fallas llegan por WhatsApp o correo suelto, se pierden mensajes y no hay historial por cliente.",
    categoria: "operaciones",
    industryOnly: true,
  },
  {
    id: "tc_onboarding_manual",
    nombre: "Onboarding de clientes sin proceso",
    descripcion: "Cada cliente nuevo se explica el producto desde cero por videollamada, sin guía ni material de apoyo.",
    categoria: "operaciones",
    industryOnly: true,
  },
  {
    id: "tc_sin_documentacion",
    nombre: "Producto sin documentación",
    descripcion: "No hay tutoriales ni ayuda escrita, cada duda del cliente pasa forzosamente por el equipo.",
    categoria: "operaciones",
    industryOnly: true,
  },
  {
    id: "tc_ventas_sin_crm",
    nombre: "Pipeline de ventas sin CRM",
    descripcion: "Los prospectos B2B se siguen en la memoria o en un Excel, se pierden oportunidades por falta de seguimiento.",
    categoria: "captacion",
    industryOnly: true,
  },
  {
    id: "tc_pricing_no_validado",
    nombre: "Precios sin validar contra el mercado",
    descripcion: "El precio se puso una vez sin comparar competencia ni calcular el costo real de atender a cada cliente.",
    categoria: "datos",
    industryOnly: true,
  },
  {
    id: "tc_dependencia_founder_ventas",
    nombre: "Todas las ventas dependen del fundador",
    descripcion: "No hay proceso de ventas replicable, si el fundador no cierra el trato, no se cierra.",
    categoria: "ventas",
    industryOnly: true,
  },
  {
    id: "tc_sin_metricas_producto",
    nombre: "Sin métricas de uso del producto",
    descripcion: "No mide qué funciones usan los clientes, quién está activo ni quién está a punto de cancelar.",
    categoria: "datos",
    industryOnly: true,
  },
  {
    id: "tc_incidentes_sin_registro",
    nombre: "Fallas del sistema sin registro",
    descripcion: "Cuando algo se cae se arregla y ya, sin documentar la causa ni evitar que se repita.",
    categoria: "operaciones",
    industryOnly: true,
  },
  {
    id: "tc_sin_casos_exito",
    nombre: "Sin casos de éxito visibles",
    descripcion: "No muestra resultados reales de clientes actuales para atraer y convencer a nuevos prospectos.",
    categoria: "presencia_digital",
    industryOnly: true,
  },
]

const actions: KnowledgeAction[] = [
  {
    id: "tc_implementar_ticketing",
    titulo: "Implementar sistema de tickets de soporte",
    descripcion: "Usar herramienta como Freshdesk, Zendesk o incluso un formulario con seguimiento para centralizar y dar trazabilidad a cada caso.",
    presupuestoRequerido: "bajo",
    impacto: "rapido",
    industryOnly: true,
  },
  {
    id: "tc_medir_churn",
    titulo: "Medir y dar seguimiento a la cancelación",
    descripcion: "Registrar cada baja con su motivo y revisar el número mensual para detectar patrones antes de que crezca.",
    presupuestoRequerido: "bajo",
    impacto: "rapido",
    industryOnly: true,
  },
  {
    id: "tc_documentar_producto",
    titulo: "Crear documentación del producto",
    descripcion: "Escribir guías y tutoriales básicos de las dudas más frecuentes para reducir tickets repetidos.",
    presupuestoRequerido: "bajo",
    impacto: "mediano_plazo",
    industryOnly: true,
  },
  {
    id: "tc_implementar_crm_ventas",
    titulo: "Implementar CRM de ventas B2B",
    descripcion: "Usar HubSpot, Pipedrive o similar para dar seguimiento estructurado a cada prospecto y no depender de la memoria.",
    presupuestoRequerido: "bajo",
    impacto: "mediano_plazo",
    industryOnly: true,
  },
  {
    id: "tc_automatizar_onboarding",
    titulo: "Automatizar el onboarding de clientes",
    descripcion: "Crear una secuencia de correos y un checklist de primeros pasos para que el cliente avance sin depender de una llamada.",
    presupuestoRequerido: "bajo",
    impacto: "mediano_plazo",
    industryOnly: true,
  },
  {
    id: "tc_dashboard_producto",
    titulo: "Implementar analítica de uso del producto",
    descripcion: "Instrumentar el producto con una herramienta como Mixpanel o Amplitude para ver qué usan los clientes y quién está en riesgo de irse.",
    presupuestoRequerido: "medio",
    impacto: "mediano_plazo",
    industryOnly: true,
  },
  {
    id: "tc_estructura_precios",
    titulo: "Validar y documentar la estructura de precios",
    descripcion: "Comparar contra competencia y calcular el costo real de servir a cada tipo de cliente antes de fijar el precio.",
    presupuestoRequerido: "bajo",
    impacto: "rapido",
    industryOnly: true,
  },
  {
    id: "tc_casos_exito_tech",
    titulo: "Documentar casos de éxito con clientes",
    descripcion: "Entrevistar a 3 clientes satisfechos y convertir sus resultados en casos de uso para ventas y marketing.",
    presupuestoRequerido: "bajo",
    impacto: "mediano_plazo",
    industryOnly: true,
  },
  {
    id: "tc_postmortems",
    titulo: "Implementar postmortems de incidentes",
    descripcion: "Documentar cada falla importante con causa raíz y acción correctiva para no repetir el mismo error.",
    presupuestoRequerido: "bajo",
    impacto: "rapido",
    industryOnly: true,
  },
]

export const TECNOLOGIA_PACK: KnowledgePack = {
  industryCode: "tecnologia",
  industryLabel: "Tecnología",

  subsectors: {
    saas: "Software / SaaS",
    desarrollo_software: "Desarrollo de software a medida",
    agencia_ti: "Agencia / Consultoría de TI",
    soporte_ti: "Soporte técnico / Mesa de ayuda",
    ciberseguridad: "Ciberseguridad",
    consultoria_tech: "Consultoría tecnológica",
    otro: "Otro servicio de tecnología",
  },

  diagnosticFocus: [
    "Retención y cancelación de clientes",
    "Soporte técnico y experiencia del cliente",
    "Captación y pipeline de ventas B2B",
    "Documentación y autoservicio",
    "Métricas de uso del producto",
    "Estructura de precios y rentabilidad",
  ],

  promptGuidance: `Este negocio es de TECNOLOGÍA (software, SaaS, desarrollo a medida, agencia de TI, ciberseguridad, soporte técnico, etc.).
NO trates este negocio como un restaurante, tienda o consultoría genérica. NO menciones "menú", "inventario de productos físicos", "mermas" ni "punto de venta".

DATOS DISPONIBLES en respuestas_branch (úsalos para personalizar):
- tipo_producto: tipo de negocio (saas, desarrollo_custom, soporte_ti, ciberseguridad, consultoria)
- como_captas_clientes: cómo capta clientes (referidos, outbound, contenido, marketplace, ventas directas)
- tienes_soporte_estructurado: si tiene sistema de tickets o soporte por canales sueltos
- mides_churn: si mide y da seguimiento a la cancelación de clientes
- como_haces_onboarding: cómo integra a nuevos clientes (manual, automatizado, documentado)
- Si tiene documentación o tutoriales del producto
- Si tiene métricas de uso del producto

Enfócate en:
- Cómo captan y cierran ventas B2B (usa como_captas_clientes)
- Cómo dan soporte técnico y si tienen trazabilidad (usa tienes_soporte_estructurado)
- Si miden cancelación y por qué se van los clientes (usa mides_churn)
- Cómo integran a clientes nuevos (usa como_haces_onboarding)
- Documentación y autoservicio para reducir carga de soporte
- Estructura de precios y validación contra el mercado`,

  maturityDimensions: [
    {
      nombre: "Soporte al cliente",
      descripcion: "Canales y trazabilidad del soporte técnico",
      niveles: [
        "WhatsApp o correo suelto, sin registro",
        "Bandeja compartida sin categorización",
        "Sistema de tickets básico",
        "Tickets con SLA y base de conocimiento",
        "Soporte omnicanal con métricas y autoservicio",
      ],
    },
    {
      nombre: "Ventas y captación",
      descripcion: "Proceso comercial B2B",
      niveles: [
        "Todo depende del fundador, sin proceso",
        "Referidos sin pipeline definido",
        "CRM básico con seguimiento manual",
        "Pipeline estructurado con métricas de conversión",
        "Proceso de ventas replicable con equipo dedicado",
      ],
    },
    {
      nombre: "Producto y datos",
      descripcion: "Visibilidad sobre el uso del producto y la retención",
      niveles: [
        "Sin métricas de uso ni de cancelación",
        "Cancelación registrada sin análisis",
        "Dashboard básico de uso del producto",
        "Métricas de activación y retención por cohorte",
        "Analítica predictiva de riesgo de cancelación",
      ],
    },
  ],

  benchmarks: [
    {
      metrica: "Tasa de cancelación mensual",
      valor: "3-7%",
      descripcion: "Porcentaje de clientes que cancelan cada mes en SaaS/tecnología PYME",
    },
    {
      metrica: "Costo de adquisición de cliente",
      valor: "$1,800-5,400 MXN",
      descripcion: "Costo promedio para conseguir un nuevo cliente B2B",
    },
    {
      metrica: "Tiempo de onboarding",
      valor: "3-14 días",
      descripcion: "Días desde que un cliente contrata hasta que usa el producto de forma activa",
    },
    {
      metrica: "Tasa de conversión demo a cliente",
      valor: "15-25%",
      descripcion: "Porcentaje de demostraciones que se convierten en clientes pagados",
    },
    {
      metrica: "Ingreso recurrente por cliente",
      valor: "$900-3,600 MXN/mes",
      descripcion: "Ticket promedio mensual por cliente en negocios de tecnología PYME",
    },
  ],


  symptoms,
  actions,

  fallbackDiagnosis: {
    texto:
      "Tu negocio de tecnología tiene oportunidades claras para reducir la cancelación de clientes, estructurar el soporte técnico y hacer que las ventas no dependan de una sola persona. Con procesos básicos puedes crecer sin que cada cliente nuevo te cueste el doble de esfuerzo.",
    beneficios: [
      "Reduce la cancelación al detectar clientes en riesgo a tiempo",
      "Libera tiempo del equipo con soporte y onboarding estructurados",
      "Vende de forma más consistente sin depender de una sola persona",
    ],
    sugerencia:
      "Empieza por registrar el motivo de cada cliente que cancele durante un mes. Ese dato solo te va a decir si el problema es de producto, de precio o de soporte.",
    plan: {
      dia_30: "Implementa sistema de tickets y empieza a registrar cada cancelación con su motivo",
      dia_60: "Crea documentación básica del producto y un CRM simple para el pipeline de ventas",
      dia_90: "Automatiza el onboarding e implementa métricas de uso del producto",
    },
  },
}
