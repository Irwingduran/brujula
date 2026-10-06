-- FORM-010: constancia de los textos de privacidad que vio cada persona y de
-- la casilla opcional de seguimiento. Todo opcional: los registros existentes
-- quedan en NULL a propósito, porque no hay constancia de qué vieron.
ALTER TABLE "WizardSession"
  ADD COLUMN "aviso_version" TEXT;

ALTER TABLE "Lead"
  ADD COLUMN "aviso_version" TEXT,
  ADD COLUMN "consentimiento_seguimiento_at" TIMESTAMP(3);
