-- DATA-011: progreso incremental del wizard antes de completarse.
-- Aditiva: no modifica ninguna tabla existente.
CREATE TABLE "WizardSession" (
    "id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "paso_actual" INTEGER NOT NULL DEFAULT 0,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "nombre" TEXT,
    "email" TEXT,
    "lead_id" TEXT,
    "purge_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WizardSession_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "WizardSession_lead_id_key" ON "WizardSession"("lead_id");

CREATE INDEX "WizardSession_lead_id_idx" ON "WizardSession"("lead_id");

CREATE INDEX "WizardSession_purge_at_idx" ON "WizardSession"("purge_at");
