-- Fase 2A: migración estrictamente aditiva.
-- No se toca ni reescribe ningún Lead, WizardSession o formulario histórico.
-- Los enlaces /resultado/<leadId> ya emitidos siguen siendo compatibles mediante
-- el canje controlado en la ruta de resultado; los nuevos enlaces usan tokens opacos.
CREATE TABLE "PublicResultAccess" (
    "id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "lead_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    CONSTRAINT "PublicResultAccess_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PublicResultAccess_token_hash_key" ON "PublicResultAccess"("token_hash");
CREATE INDEX "PublicResultAccess_lead_id_idx" ON "PublicResultAccess"("lead_id");
CREATE INDEX "PublicResultAccess_revoked_at_idx" ON "PublicResultAccess"("revoked_at");
ALTER TABLE "PublicResultAccess" ADD CONSTRAINT "PublicResultAccess_lead_id_fkey"
  FOREIGN KEY ("lead_id") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "DiagnosisExtensionSession" (
    "id" TEXT NOT NULL,
    "lead_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3) NOT NULL,
    "purge_at" TIMESTAMP(3) NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'iniciada',
    "version" INTEGER NOT NULL DEFAULT 0,
    "pregunta_actual" INTEGER NOT NULL DEFAULT 0,
    "preguntas_totales" INTEGER NOT NULL DEFAULT 0,
    "question_plan_json" JSONB NOT NULL,
    "respuestas_json" JSONB NOT NULL DEFAULT '[]',
    "evidencia_json" JSONB NOT NULL DEFAULT '[]',
    "resultado_extendido" JSONB,
    "result_version" TEXT,
    CONSTRAINT "DiagnosisExtensionSession_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DiagnosisExtensionSession_lead_id_key" ON "DiagnosisExtensionSession"("lead_id");
CREATE INDEX "DiagnosisExtensionSession_estado_expires_at_idx" ON "DiagnosisExtensionSession"("estado", "expires_at");
CREATE INDEX "DiagnosisExtensionSession_purge_at_idx" ON "DiagnosisExtensionSession"("purge_at");
ALTER TABLE "DiagnosisExtensionSession" ADD CONSTRAINT "DiagnosisExtensionSession_lead_id_fkey"
  FOREIGN KEY ("lead_id") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
