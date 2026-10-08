-- La columna se agregó a producción fuera de las migraciones (commit 1993f30)
-- y una base creada desde cero no la tenía. QA-008 lo detectó al levantar la
-- base de pruebas. IF NOT EXISTS: en producción, donde ya existe, no hace nada.
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "plan_desarrollo" JSONB;
