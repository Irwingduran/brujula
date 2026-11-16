-- Visita por fuera hecha por el agente remoto (docs/AGENTE_VISITA_EXTERNA.md):
-- el encargo que se le manda por webhook, lo que devuelve y la revisión del
-- dueño. Al aprobarse se materializa como VisitaExterna (campana "agente_v0").
CREATE TABLE "VisitaAgente" (
  "id"                  TEXT NOT NULL,
  "created_at"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"          TIMESTAMP(3) NOT NULL,
  "estado"              TEXT NOT NULL DEFAULT 'pendiente',
  "sesion_id"           TEXT,
  "lead_id"             TEXT,
  "entrada"             JSONB NOT NULL,
  "limite_minutos"      INTEGER NOT NULL DEFAULT 10,
  "intentos"            INTEGER NOT NULL DEFAULT 0,
  "enviado_at"          TIMESTAMP(3),
  "resultado_raw"       JSONB,
  "recibido_at"         TIMESTAMP(3),
  "duracion_s"          INTEGER,
  "negocio_encontrado"  JSONB,
  "confianza"           TEXT,
  "criterios"           JSONB,
  "evidencia"           JSONB,
  "capturas"            JSONB,
  "descartados"         JSONB,
  "errores"             TEXT[] DEFAULT ARRAY[]::TEXT[],
  "competidor"          TEXT,
  "mensaje"             TEXT,
  "notas"               TEXT NOT NULL DEFAULT '',
  "revisado_at"         TIMESTAMP(3),
  "revision_comentario" TEXT,
  "visita_externa_id"   TEXT,

  CONSTRAINT "VisitaAgente_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "VisitaAgente_visita_externa_id_key" ON "VisitaAgente"("visita_externa_id");
CREATE INDEX "VisitaAgente_estado_idx" ON "VisitaAgente"("estado");
CREATE INDEX "VisitaAgente_sesion_id_idx" ON "VisitaAgente"("sesion_id");
CREATE INDEX "VisitaAgente_lead_id_idx" ON "VisitaAgente"("lead_id");

ALTER TABLE "VisitaAgente"
  ADD CONSTRAINT "VisitaAgente_lead_id_fkey"
  FOREIGN KEY ("lead_id") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "VisitaAgente"
  ADD CONSTRAINT "VisitaAgente_visita_externa_id_fkey"
  FOREIGN KEY ("visita_externa_id") REFERENCES "VisitaExterna"("id") ON DELETE SET NULL ON UPDATE CASCADE;
