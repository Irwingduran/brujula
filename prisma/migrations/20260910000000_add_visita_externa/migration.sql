-- Revisiones hechas a mano fuera de Brújula (brujula-expo/visita.html) que se
-- importan desde CSV y se cruzan con el Lead para que el diagnóstico retome
-- la conversación de la tarjeta.
CREATE TABLE "VisitaExterna" (
  "id"               TEXT NOT NULL,
  "codigo"           TEXT NOT NULL,
  "codigo_corto"     TEXT NOT NULL,
  "campana"          TEXT NOT NULL DEFAULT 'expo_pyme_2026',
  "fecha"            TIMESTAMP(3) NOT NULL,
  "importado_at"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "negocio"          TEXT NOT NULL,
  "stand"            TEXT,
  "vende"            TEXT,
  "ciudad"           TEXT,
  "giro"             TEXT,
  "url"              TEXT,
  "host"             TEXT,
  "red"              TEXT,
  "competidor"       TEXT,
  "veredicto"        TEXT NOT NULL,
  "veredicto_titulo" TEXT NOT NULL,
  "enc"              INTEGER NOT NULL,
  "web"              INTEGER NOT NULL,
  "red_pct"          INTEGER NOT NULL,
  "mensaje"          TEXT,
  "criterios"        JSONB NOT NULL,
  "evidencia"        TEXT NOT NULL DEFAULT '',
  "hallazgos"        TEXT[],
  "sintomas"         TEXT[],
  "raw_json"         JSONB NOT NULL,
  "lead_id"          TEXT,
  "vinculo"          TEXT,
  "vinculado_at"     TIMESTAMP(3),

  CONSTRAINT "VisitaExterna_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "VisitaExterna_codigo_key" ON "VisitaExterna"("codigo");
CREATE UNIQUE INDEX "VisitaExterna_lead_id_key" ON "VisitaExterna"("lead_id");
CREATE INDEX "VisitaExterna_campana_idx" ON "VisitaExterna"("campana");
CREATE INDEX "VisitaExterna_codigo_corto_idx" ON "VisitaExterna"("codigo_corto");
CREATE INDEX "VisitaExterna_host_idx" ON "VisitaExterna"("host");

ALTER TABLE "VisitaExterna"
  ADD CONSTRAINT "VisitaExterna_lead_id_fkey"
  FOREIGN KEY ("lead_id") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;
