import type { KnowledgePack, KnowledgeSymptom, KnowledgeAction } from "./types"

const symptoms: KnowledgeSymptom[] = [
  {
    id: "mf_produccion_sin_planificar",
    nombre: "Producción sin plan ni orden de trabajo",
    descripcion: "Cada día se decide qué producir según lo urgente, sin una planeación semanal ni orden de trabajo formal.",
    categoria: "operaciones",
    industryOnly: true,
  },
  {
    id: "mf_mermas_sin_medir",
    nombre: "Desperdicio de materia prima sin medir",
    descripcion: "No se sabe cuánta materia prima se pierde en el proceso, solo se nota cuando falta para producir.",
    categoria: "datos",
    industryOnly: true,
  },
  {
    id: "mf_mantenimiento_correctivo",
    nombre: "Mantenimiento de maquinaria solo cuando falla",
    descripcion: "No hay calendario de mantenimiento preventivo, las máquinas se reparan hasta que se descomponen.",
    categoria: "operaciones",
    industryOnly: true,
  },
  {
    id: "mf_calidad_sin_proceso",
    nombre: "Control de calidad sin estandarizar",
    descripcion: "La revisión de calidad depende del criterio de cada operador, sin checklist ni criterios escritos.",
    categoria: "operaciones",
    industryOnly: true,
  },
  {
    id: "mf_inventario_materia_prima_manual",
    nombre: "Inventario de materia prima y producto terminado en papel",
    descripcion: "El conteo de insumos y producto terminado se lleva a mano o en Excel suelto, sin visibilidad en tiempo real.",
    categoria: "operaciones",
    industryOnly: true,
  },
  {
    id: "mf_pedidos_manuales_mf",
    nombre: "Pedidos y cotizaciones a clientes sin sistema",
    descripcion: "Los pedidos llegan por WhatsApp o teléfono, se cometen errores de cantidad, especificación o fecha de entrega.",
    categoria: "captacion",
    industryOnly: true,
  },
  {
    id: "mf_proveedores_sin_evaluacion",
    nombre: "Proveedores sin evaluación de cumplimiento",
    descripcion: "No hay comparación de precios ni seguimiento a tiempos de entrega o calidad de los proveedores actuales.",
    categoria: "operaciones",
    industryOnly: true,
  },
  {
    id: "mf_sin_trazabilidad",
    nombre: "Sin trazabilidad de lotes de producción",
    descripcion: "Si un cliente reporta un producto defectuoso, no se puede rastrear de qué lote o turno salió.",
    categoria: "datos",
    industryOnly: true,
  },
  {
    id: "mf_seguridad_sin_protocolo",
    nombre: "Protocolos de seguridad laboral informales",
    descripcion: "No hay procedimientos escritos de seguridad en planta, se enseñan de palabra y de forma inconsistente.",
    categoria: "operaciones",
    industryOnly: true,
  },
  {
    id: "mf_capacidad_no_medida",
    nombre: "Capacidad de producción sin medir",
    descripcion: "No se sabe cuánto se puede producir realmente por turno ni qué tan cerca se está de ese límite.",
    categoria: "datos",
    industryOnly: true,
  },
]

const actions: KnowledgeAction[] = [
  {
    id: "mf_implementar_mrp",
    titulo: "Implementar planificación de producción básica",
    descripcion: "Usar una hoja de cálculo estructurada o un MRP básico para planear qué producir según pedidos y capacidad.",
    presupuestoRequerido: "bajo",
    impacto: "mediano_plazo",
    industryOnly: true,
  },
  {
    id: "mf_control_mermas",
    titulo: "Digitalizar el control de mermas",
    descripcion: "Registrar la materia prima que entra y el producto que sale por orden de producción para identificar dónde se pierde.",
    presupuestoRequerido: "bajo",
    impacto: "rapido",
    industryOnly: true,
  },
  {
    id: "mf_mantenimiento_preventivo",
    titulo: "Programar mantenimiento preventivo",
    descripcion: "Crear un calendario de mantenimiento por máquina con alertas basadas en horas de uso, no en fallas.",
    presupuestoRequerido: "bajo",
    impacto: "mediano_plazo",
    industryOnly: true,
  },
  {
    id: "mf_estandarizar_calidad",
    titulo: "Crear checklist de control de calidad",
    descripcion: "Definir criterios de calidad por proceso en un checklist simple que cualquier operador pueda seguir.",
    presupuestoRequerido: "bajo",
    impacto: "rapido",
    industryOnly: true,
  },
  {
    id: "mf_inventario_digital",
    titulo: "Digitalizar inventario de materia prima y producto terminado",
    descripcion: "Usar un sistema de inventario simple con alertas de stock mínimo para insumos y producto terminado.",
    presupuestoRequerido: "medio",
    impacto: "mediano_plazo",
    industryOnly: true,
  },
  {
    id: "mf_portal_pedidos",
    titulo: "Crear canal digital de pedidos",
    descripcion: "Catálogo o formulario para que clientes B2B hagan pedidos estructurados, con cantidades y especificaciones claras.",
    presupuestoRequerido: "bajo",
    impacto: "rapido",
    industryOnly: true,
  },
  {
    id: "mf_evaluar_proveedores",
    titulo: "Implementar evaluación de proveedores",
    descripcion: "Comparar periódicamente precio, tiempo de entrega y calidad de al menos dos proveedores por insumo clave.",
    presupuestoRequerido: "bajo",
    impacto: "mediano_plazo",
    industryOnly: true,
  },
  {
    id: "mf_trazabilidad_lotes",
    titulo: "Implementar trazabilidad de lotes",
    descripcion: "Asignar número de lote a cada corrida de producción para poder rastrear un defecto hasta su origen.",
    presupuestoRequerido: "bajo",
    impacto: "mediano_plazo",
    industryOnly: true,
  },
  {
    id: "mf_dashboard_produccion",
    titulo: "Crear dashboard de capacidad y eficiencia",
    descripcion: "Panel simple con producción real vs planeada por turno para ver dónde se pierde capacidad.",
    presupuestoRequerido: "bajo",
    impacto: "rapido",
    industryOnly: true,
  },
]

export const MANUFACTURA_PACK: KnowledgePack = {
  industryCode: "manufactura",
  industryLabel: "Manufactura / Producción",

  subsectors: {
    alimentos_procesados: "Alimentos procesados",
    textil_confeccion: "Textil / Confección",
    metalmecanica: "Metalmecánica",
    plasticos_empaques: "Plásticos / Empaques",
    muebles_madera: "Muebles / Madera",
    quimicos_cosmeticos: "Químicos / Cosméticos",
    otro: "Otra manufactura",
  },

  diagnosticFocus: [
    "Planificación y control de producción",
    "Mermas y desperdicio de materia prima",
    "Mantenimiento de maquinaria",
    "Control de calidad y trazabilidad",
    "Gestión de inventario y proveedores",
    "Pedidos y cotizaciones a clientes",
  ],

  promptGuidance: `Este negocio es de MANUFACTURA / PRODUCCIÓN (alimentos procesados, textil, metalmecánica, plásticos, muebles, químicos, etc.).
NO trates este negocio como una tienda, restaurante o consultoría. NO menciones "punto de venta", "clientes que visitan el local" ni "menú".

DATOS DISPONIBLES en respuestas_branch (úsalos para personalizar):
- tipo_produccion: tipo de producto que fabrica
- como_planeas_produccion: cómo planea la producción (por_urgencia, hoja_calculo, sistema_mrp)
- mides_mermas: si mide el desperdicio de materia prima
- mantenimiento_maquinaria: cómo hace mantenimiento (correctivo, preventivo)
- como_controlas_calidad: cómo controla calidad (criterio_operador, checklist, sistema)
- como_recibes_pedidos: cómo recibe pedidos de clientes (whatsapp, telefono, sistema)
- Si tiene trazabilidad de lotes
- Si evalúa proveedores periódicamente

Enfócate en:
- Cómo planean y controlan la producción (usa como_planeas_produccion)
- Mermas y desperdicio de materia prima (usa mides_mermas)
- Mantenimiento de maquinaria: correctivo vs preventivo
- Control de calidad y trazabilidad de lotes
- Gestión de inventario de materia prima y producto terminado
- Cómo reciben y gestionan pedidos de clientes (usa como_recibes_pedidos)`,

  maturityDimensions: [
    {
      nombre: "Planificación de producción",
      descripcion: "Cómo se decide qué y cuánto producir",
      niveles: [
        "Se produce según urgencia del día",
        "Plan semanal informal sin registro",
        "Hoja de cálculo con órdenes de producción",
        "Sistema MRP básico con capacidad calculada",
        "Planificación integrada con demanda e inventario en tiempo real",
      ],
    },
    {
      nombre: "Control de calidad y mermas",
      descripcion: "Estandarización de calidad y control de desperdicio",
      niveles: [
        "Calidad a criterio del operador, mermas sin medir",
        "Revisión visual sin checklist, mermas estimadas",
        "Checklist de calidad por proceso",
        "Control de calidad documentado con métricas de merma",
        "Trazabilidad completa por lote con control estadístico",
      ],
    },
    {
      nombre: "Mantenimiento y capacidad",
      descripcion: "Gestión de maquinaria y visibilidad de capacidad real",
      niveles: [
        "Mantenimiento solo cuando falla la máquina",
        "Revisiones esporádicas sin calendario",
        "Calendario de mantenimiento preventivo básico",
        "Mantenimiento programado con alertas por uso",
        "Mantenimiento predictivo con dashboard de capacidad",
      ],
    },
  ],

  benchmarks: [
    {
      metrica: "Merma de materia prima",
      valor: "3-8%",
      descripcion: "Porcentaje de materia prima que se pierde en el proceso productivo en manufactura PYME",
    },
    {
      metrica: "Eficiencia general de equipo (OEE)",
      valor: "55-70%",
      descripcion: "Porcentaje de capacidad productiva realmente aprovechada en plantas PYME",
    },
    {
      metrica: "Tiempo de inactividad no planificado",
      valor: "10-20%",
      descripcion: "Porcentaje del tiempo productivo perdido por paros no programados de maquinaria",
    },
    {
      metrica: "Costo por hora-máquina parada",
      valor: "$360-900 MXN",
      descripcion: "Costo estimado por cada hora que una línea de producción está detenida",
    },
    {
      metrica: "Cumplimiento de entregas a tiempo",
      valor: "80-92%",
      descripcion: "Porcentaje de pedidos entregados en la fecha comprometida al cliente",
    },
  ],


  symptoms,
  actions,

  fallbackDiagnosis: {
    texto:
      "Tu planta tiene oportunidades claras para reducir mermas, evitar paros de maquinaria no planeados y tener control real sobre lo que se produce cada día. Con herramientas básicas puedes recuperar margen sin una inversión grande en equipo nuevo.",
    beneficios: [
      "Reduce el desperdicio de materia prima con control por orden de producción",
      "Evita paros costosos con mantenimiento preventivo",
      "Cumple más entregas a tiempo con planificación real de capacidad",
    ],
    sugerencia:
      "Empieza por registrar la merma de tu producto o insumo principal durante dos semanas. Ese dato solo te va a decir si el problema está en el proceso, en el operador o en la materia prima.",
    plan: {
      dia_30: "Implementa registro de mermas y un checklist básico de control de calidad",
      dia_60: "Programa mantenimiento preventivo de tu maquinaria crítica y digitaliza el inventario",
      dia_90: "Implementa trazabilidad de lotes y un canal digital de pedidos para tus clientes",
    },
  },
}
