-- La bandeja de salida de hechos de negocio (PR6 del plan de Lisboa).
--
-- Aditiva: una tabla nueva y nada más. No toca ninguna fila existente, así que
-- se puede aplicar con el sitio arriba.
--
-- Para revertir:
--   DROP TABLE "EventoDominio";

CREATE TABLE "EventoDominio" (
  "id"           TEXT NOT NULL,
  "created_at"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "tipo"         TEXT NOT NULL,
  "clave"        TEXT NOT NULL,
  "payload"      JSONB NOT NULL,
  "procesado_at" TIMESTAMP(3),
  "intentos"     INTEGER NOT NULL DEFAULT 0,
  "error"        TEXT,

  CONSTRAINT "EventoDominio_pkey" PRIMARY KEY ("id")
);

-- La idempotencia del hito: dos intentos de registrar lo mismo dejan una fila.
CREATE UNIQUE INDEX "EventoDominio_clave_key" ON "EventoDominio"("clave");

-- La consulta del procesador: lo pendiente, lo más viejo primero.
CREATE INDEX "EventoDominio_procesado_at_created_at_idx"
  ON "EventoDominio"("procesado_at", "created_at");
