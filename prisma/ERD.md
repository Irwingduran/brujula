```mermaid
erDiagram

  "Lead" {
    String id "🗝️"
    DateTime created_at 
    DateTime ultima_actividad_at 
    DateTime diagnostico_email_claimed_at "❓"
    DateTime llamada_solicitada_at "❓"
    DateTime llamada_confirmada_at "❓"
    String nombre 
    String email 
    String telefono "❓"
    String industria 
    String tamano_empresa 
    String dolores_principales 
    String herramientas_actuales 
    String descripcion_problema 
    String url_sitio 
    Json website_analisis "❓"
    String nombre_negocio "❓"
    String ciudad "❓"
    String que_vende "❓"
    String industria_otra "❓"
    String dolor_otro "❓"
    String herramienta_otra "❓"
    Json evidencia_json "❓"
    String formulario_version "❓"
    Json contexto_externo_json "❓"
    String origen "❓"
    String cupon "❓"
    String visita_codigo "❓"
    String aviso_version "❓"
    DateTime consentimiento_seguimiento_at "❓"
    String presupuesto 
    String urgencia 
    Json respuestas_branch 
    String respuestas_ia 
    Json score "❓"
    Json diagnostico "❓"
    Json diagnostico_ia "❓"
    Json briefing_profesional "❓"
    Json plan_desarrollo "❓"
    String segmento 
    String estado_pipeline 
    DateTime llamada_agendada_at "❓"
    String enlace_reunion "❓"
    DateTime reunion_notificado_at "❓"
    String notas_freelancer 
    String notas_llamada "❓"
    DateTime propuesta_enviada_at "❓"
    String segmento_diagnostico "❓"
    Int madurez_digital "❓"
    String perfil_riesgo "❓"
    Json sintomas_json "❓"
    Json acciones_json "❓"
    Json diagnostico_v2 "❓"
    String pipeline_version "❓"
    Int pipeline_duration_ms "❓"
    String feedback_diagnostico "❓"
    DateTime feedback_diagnostico_at "❓"
    Int score_dinamico 
    Int emails_abiertos 
    Int visitas_propuesta 
    DateTime ultima_visita_at "❓"
    }
  

  "VisitaExterna" {
    String id "🗝️"
    String codigo 
    String codigo_corto 
    String campana 
    DateTime fecha 
    DateTime importado_at 
    String negocio 
    String stand "❓"
    String vende "❓"
    String ciudad "❓"
    String giro "❓"
    String url "❓"
    String host "❓"
    String red "❓"
    String competidor "❓"
    String veredicto 
    String veredicto_titulo 
    Int enc 
    Int web 
    Int red_pct 
    String mensaje "❓"
    Json criterios 
    String evidencia 
    String hallazgos 
    String sintomas 
    Json raw_json 
    String vinculo "❓"
    DateTime vinculado_at "❓"
    DateTime publicado_at "❓"
    Int publicado_version "❓"
    Json publicado_json "❓"
    }
  

  "VisitaAgente" {
    String id "🗝️"
    DateTime created_at 
    DateTime updated_at 
    String estado 
    String sesion_id "❓"
    Json entrada 
    Int limite_minutos 
    Int intentos 
    DateTime enviado_at "❓"
    Json resultado_raw "❓"
    DateTime recibido_at "❓"
    Int duracion_s "❓"
    Json negocio_encontrado "❓"
    String confianza "❓"
    Json criterios "❓"
    Json evidencia "❓"
    Json capturas "❓"
    Json descartados "❓"
    String errores 
    String competidor "❓"
    String mensaje "❓"
    String notas 
    DateTime revisado_at "❓"
    String revision_comentario "❓"
    }
  

  "Validacion" {
    String id "🗝️"
    DateTime created_at 
    DateTime updated_at 
    String estado 
    Int version_catalogo 
    Json enviado 
    Int intentos 
    DateTime enviado_at "❓"
    String errores 
    Json resultado_raw "❓"
    Json resultado "❓"
    DateTime recibido_at "❓"
    Int duracion_s "❓"
    DateTime publicado_at "❓"
    DateTime aviso_admin_at "❓"
    DateTime revisado_at "❓"
    String revision_comentario "❓"
    }
  

  "Ajuste" {
    String clave "🗝️"
    String valor 
    DateTime updated_at 
    }
  

  "Service" {
    String id "🗝️"
    DateTime created_at 
    DateTime updated_at 
    String name 
    String slug 
    String short_description 
    String long_description 
    String industries 
    String category 
    String pain_points 
    String tags 
    String price_monthly "❓"
    String price_setup "❓"
    String timeline "❓"
    String deliverables 
    String roi_estimate "❓"
    String case_study_title "❓"
    String case_study_text "❓"
    Boolean active 
    Boolean featured 
    Int sort_order 
    }
  

  "User" {
    String id "🗝️"
    DateTime created_at 
    DateTime updated_at 
    String name 
    String email 
    String password_hash 
    String role 
    Boolean active 
    DateTime last_login_at "❓"
    }
  

  "LeadService" {
    DateTime assigned_at 
    String assigned_by 
    String status 
    String notes "❓"
    }
  

  "WizardSession" {
    String id "🗝️"
    DateTime created_at 
    DateTime updated_at 
    Int paso_actual 
    Json payload 
    String nombre "❓"
    String email "❓"
    String lead_id "❓"
    DateTime purge_at 
    String aviso_version "❓"
    }
  

  "KnowledgeChunk" {
    String id "🗝️"
    String contenido 
    String industria 
    String segmento "❓"
    String tipo 
    String fuente 
    Boolean activo 
    String leadId "❓"
    DateTime revisadoEn "❓"
    DateTime creadoEn 
    }
  

  "PublicResultAccess" {
    String id "🗝️"
    String token_hash 
    DateTime created_at 
    DateTime last_used_at "❓"
    DateTime revoked_at "❓"
    String canal 
    String destinatario "❓"
    DateTime enviado_at "❓"
    DateTime primera_apertura_at "❓"
    Int aperturas 
    }
  

  "DiagnosisExtensionSession" {
    String id "🗝️"
    DateTime created_at 
    DateTime updated_at 
    DateTime started_at 
    DateTime last_activity_at 
    DateTime completed_at "❓"
    DateTime expires_at 
    DateTime purge_at 
    String estado 
    Int version 
    Int pregunta_actual 
    Int preguntas_totales 
    Json question_plan_json 
    Json respuestas_json 
    Json evidencia_json 
    Json resultado_extendido "❓"
    String result_version "❓"
    }
  

  "DiagnosisExtensionEvent" {
    String id "🗝️"
    String event_type 
    Int question_index "❓"
    String question_id "❓"
    Json metadata_json "❓"
    DateTime occurred_at 
    }
  

  "ContactoComercial" {
    String id "🗝️"
    DateTime created_at 
    DateTime updated_at 
    Int version 
    String nombre 
    String negocio 
    String origen 
    String email "❓"
    String telefono "❓"
    String canal 
    String etapa 
    String siguiente_accion "❓"
    String siguiente_tipo "❓"
    DateTime siguiente_fecha "❓"
    DateTime llamada_confirmada_at "❓"
    String nombre_contacto "❓"
    String trato "❓"
    String origen_tipo "❓"
    String evento_nombre "❓"
    String zona_horaria "❓"
    String horario_preferido "❓"
    }
  

  "EventoComercial" {
    String id "🗝️"
    String request_id 
    DateTime created_at 
    String tipo 
    String nota 
    Json estado 
    String autor_tipo 
    String autor_id "❓"
    }
  

  "AgenteCredencial" {
    String id "🗝️"
    DateTime created_at 
    DateTime updated_at 
    String agente 
    String nombre 
    String token_hash 
    String prefijo 
    String permisos 
    Boolean activo 
    DateTime expira_at "❓"
    DateTime last_used_at "❓"
    String creada_por "❓"
    DateTime revocada_at "❓"
    }
  

  "AuditoriaAgente" {
    String id "🗝️"
    DateTime created_at 
    String agente 
    String accion 
    String recurso "❓"
    String request_id "❓"
    String resultado 
    Int status_http "❓"
    Json detalle "❓"
    String ip "❓"
    }
  

  "IdempotenciaAgente" {
    String request_id "🗝️"
    DateTime created_at 
    String agente "🗝️"
    String accion 
    String input_hash 
    String estado 
    Int status_http "❓"
    Json respuesta "❓"
    }
  

  "Consentimiento" {
    String id "🗝️"
    DateTime created_at 
    String lead_id "❓"
    String canal 
    String finalidad 
    DateTime otorgado_at 
    DateTime revocado_at "❓"
    String version_aviso "❓"
    String fuente 
    String evidencia "❓"
    }
  

  "TareaSeguimiento" {
    String id "🗝️"
    DateTime created_at 
    DateTime updated_at 
    String tipo 
    DateTime vence_at 
    String estado 
    String motivo 
    String creada_por 
    String origen_evento "❓"
    String resultado "❓"
    DateTime completada_at "❓"
    String tarea_padre_id "❓"
    }
  

  "Borrador" {
    String id "🗝️"
    DateTime created_at 
    DateTime updated_at 
    String canal 
    String asunto "❓"
    String texto 
    String variante_b "❓"
    String motivo 
    String estado 
    String texto_final "❓"
    String nota_rechazo "❓"
    String autor_agente 
    String request_id "❓"
    String aprobado_por "❓"
    DateTime aprobado_at "❓"
    DateTime enviado_at "❓"
    String enviado_por "❓"
    }
  

  "SenalAgente" {
    String id "🗝️"
    DateTime created_at 
    String agente 
    String contacto_id "❓"
    String tarea_id "❓"
    String tipo 
    String detalle 
    DateTime atendida_at "❓"
    String atendida_por "❓"
    }
  

  "Modulo" {
    String id "🗝️"
    DateTime created_at 
    DateTime updated_at 
    String clave 
    String nombre 
    String descripcion "❓"
    String incluye 
    Int precio_centavos "❓"
    String moneda 
    String periodicidad "❓"
    Int orden_sugerido "❓"
    Boolean activo 
    String service_id "❓"
    }
  

  "Plan" {
    String id "🗝️"
    DateTime created_at 
    DateTime updated_at 
    String lead_id "❓"
    String estado 
    }
  

  "PlanModulo" {
    String id "🗝️"
    String estado 
    DateTime contratado_at "❓"
    DateTime entregado_at "❓"
    Int precio_acordado_centavos "❓"
    }
  

  "Consentimiento_duplicados_20261202" {
    String id "🗝️"
    DateTime created_at 
    String contacto_id "❓"
    String lead_id "❓"
    String canal 
    String finalidad 
    DateTime otorgado_at 
    DateTime revocado_at "❓"
    String version_aviso "❓"
    String fuente 
    String evidencia "❓"
    String conservada_id 
    String motivo 
    DateTime respaldado_at 
    }
  

  "EventoDominio" {
    String id "🗝️"
    DateTime created_at 
    String tipo 
    String clave 
    Json payload 
    DateTime procesado_at "❓"
    Int intentos 
    String error "❓"
    }
  
    "VisitaExterna" |o--|o "Lead" : "lead"
    "VisitaAgente" }o--|o "Lead" : "lead"
    "VisitaAgente" |o--|o "VisitaExterna" : "visita_externa"
    "Validacion" }o--|| "Lead" : "lead"
    "LeadService" }o--|| "Lead" : "lead"
    "LeadService" }o--|| "Service" : "service"
    "PublicResultAccess" }o--|o "Lead" : "lead"
    "PublicResultAccess" }o--|o "VisitaExterna" : "visita_externa"
    "DiagnosisExtensionSession" |o--|| "Lead" : "lead"
    "DiagnosisExtensionEvent" }o--|| "Lead" : "lead"
    "DiagnosisExtensionEvent" }o--|o "DiagnosisExtensionSession" : "session"
    "ContactoComercial" |o--|o "Lead" : "lead"
    "ContactoComercial" |o--|o "WizardSession" : "wizard_session"
    "EventoComercial" }o--|| "ContactoComercial" : "contacto"
    "AuditoriaAgente" }o--|o "AgenteCredencial" : "credencial"
    "Consentimiento" }o--|o "ContactoComercial" : "contacto"
    "TareaSeguimiento" }o--|| "ContactoComercial" : "contacto"
    "Borrador" }o--|o "TareaSeguimiento" : "tarea"
    "Borrador" }o--|| "ContactoComercial" : "contacto"
    "SenalAgente" }o--|o "Borrador" : "borrador"
    "Plan" |o--|| "ContactoComercial" : "contacto"
    "PlanModulo" }o--|| "Plan" : "plan"
    "PlanModulo" }o--|| "Modulo" : "modulo"
```
