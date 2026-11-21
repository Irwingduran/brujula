-- Conciliación cruzada hecha por el agente validador (Valente).
-- El resultado llega por POST /api/validador/{id}/resultado y queda como
-- lectura paralela: `estado` no pasa de `recibida` sin revisión humana.
CREATE TABLE "Validacion" (
  "id"                  TEXT         NOT NULL,
  "created_at"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"          TIMESTAMP(3) NOT NULL,
  "estado"              TEXT         NOT NULL DEFAULT 'pendiente',
  "lead_id"             TEXT         NOT NULL,
  "version_catalogo"    INTEGER      NOT NULL,
  "enviado"             JSONB        NOT NULL,
  "intentos"            INTEGER      NOT NULL DEFAULT 0,
  "enviado_at"          TIMESTAMP(3),
  "errores"             TEXT[]       DEFAULT ARRAY[]::TEXT[],
  "resultado_raw"       JSONB,
  "resultado"           JSONB,
  "recibido_at"         TIMESTAMP(3),
  "duracion_s"          INTEGER,
  "revisado_at"         TIMESTAMP(3),
  "revision_comentario" TEXT,

  CONSTRAINT "Validacion_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Validacion_estado_idx" ON "Validacion"("estado");
CREATE INDEX "Validacion_lead_id_idx" ON "Validacion"("lead_id");

ALTER TABLE "Validacion"
  ADD CONSTRAINT "Validacion_lead_id_fkey"
  FOREIGN KEY ("lead_id") REFERENCES "Lead"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
