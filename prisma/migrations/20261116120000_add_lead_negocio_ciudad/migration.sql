-- Nombre del negocio, ciudad y qué vende, declarados en el paso 1 (antes sólo
-- vivían dentro de contexto_externo_json). Permiten cruzar el lead con la
-- visita por fuera por nombre + ciudad, sin vinculación manual.
ALTER TABLE "Lead"
  ADD COLUMN "nombre_negocio" TEXT,
  ADD COLUMN "ciudad"         TEXT,
  ADD COLUMN "que_vende"      TEXT;
