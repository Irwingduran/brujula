-- Atribución del lead: con qué URL llegó al wizard (cupón de expo, referencia,
-- código de la tarjeta de visita). Todos opcionales; los leads existentes
-- quedan en NULL (= origen desconocido/orgánico).
ALTER TABLE "Lead"
  ADD COLUMN "origen" TEXT,
  ADD COLUMN "cupon" TEXT,
  ADD COLUMN "visita_codigo" TEXT;

CREATE INDEX "Lead_origen_idx" ON "Lead"("origen");
