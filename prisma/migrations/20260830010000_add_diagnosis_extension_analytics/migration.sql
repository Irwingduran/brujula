-- QA-006: telemetría privada y append-only del diagnóstico extendido.
-- No almacena capacidades, IP, datos de contacto ni valores de respuestas.
ALTER TABLE "DiagnosisExtensionSession"
  ADD COLUMN "last_activity_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE TABLE "DiagnosisExtensionEvent" (
  "id" TEXT NOT NULL,
  "lead_id" TEXT NOT NULL,
  "session_id" TEXT,
  "event_type" TEXT NOT NULL,
  "question_index" INTEGER,
  "question_id" TEXT,
  "metadata_json" JSONB,
  "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "DiagnosisExtensionEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DiagnosisExtensionEvent_session_id_occurred_at_idx"
  ON "DiagnosisExtensionEvent"("session_id", "occurred_at");
CREATE INDEX "DiagnosisExtensionEvent_lead_id_occurred_at_idx"
  ON "DiagnosisExtensionEvent"("lead_id", "occurred_at");
CREATE INDEX "DiagnosisExtensionEvent_event_type_occurred_at_idx"
  ON "DiagnosisExtensionEvent"("event_type", "occurred_at");

ALTER TABLE "DiagnosisExtensionEvent"
  ADD CONSTRAINT "DiagnosisExtensionEvent_lead_id_fkey"
  FOREIGN KEY ("lead_id") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DiagnosisExtensionEvent"
  ADD CONSTRAINT "DiagnosisExtensionEvent_session_id_fkey"
  FOREIGN KEY ("session_id") REFERENCES "DiagnosisExtensionSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;
