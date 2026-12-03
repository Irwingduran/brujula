-- Permiso de contacto único: índices únicos parciales en "Consentimiento".
--
-- Por qué: otorgarConsentimiento buscaba y después insertaba, sin índice que
-- lo respalde, así que dos solicitudes simultáneas (un reintento del wizard)
-- podían guardar dos filas vigentes para el mismo permiso.
--
-- NUNCA se destruye una constancia de consentimiento. Los duplicados vigentes
-- que haya se MUEVEN a "Consentimiento_duplicados_20261202" antes de salir de
-- la tabla, y se conserva la más antigua (su otorgado_at es la fecha original
-- del permiso). Las filas revocadas no se tocan: son prueba de que hubo
-- permiso y de que se retiró.
--
-- Esto no cambia el resultado de tieneConsentimiento: ya miraba la fila más
-- reciente y todas las duplicadas son vigentes.
--
-- ANTES de aplicarla en producción, correr estas dos consultas y revisar el
-- resultado (solo lectura):
--
--   SELECT "contacto_id", "canal", "finalidad", "fuente", COUNT(*) AS filas
--   FROM "Consentimiento"
--   WHERE "revocado_at" IS NULL AND "contacto_id" IS NOT NULL
--   GROUP BY 1,2,3,4 HAVING COUNT(*) > 1;
--
--   SELECT "lead_id", "canal", "finalidad", "fuente", COUNT(*) AS filas
--   FROM "Consentimiento"
--   WHERE "revocado_at" IS NULL AND "contacto_id" IS NULL AND "lead_id" IS NOT NULL
--   GROUP BY 1,2,3,4 HAVING COUNT(*) > 1;
--
-- Correr `prisma migrate deploy` ANTES del deploy.
--
-- Para revertirla (SQL down):
--   DROP INDEX "Consentimiento_vigente_lead_key";
--   DROP INDEX "Consentimiento_vigente_contacto_key";
--   -- Opcional, devolver los sobrantes al lugar de donde salieron:
--   INSERT INTO "Consentimiento" (
--     "id", "created_at", "contacto_id", "lead_id", "canal", "finalidad",
--     "otorgado_at", "revocado_at", "version_aviso", "fuente", "evidencia")
--   SELECT "id", "created_at", "contacto_id", "lead_id", "canal", "finalidad",
--     "otorgado_at", "revocado_at", "version_aviso", "fuente", "evidencia"
--   FROM "Consentimiento_duplicados_20261202";
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261202120000_consentimiento_unico';
--
-- La tabla de respaldo NO se borra al revertir, ni en esta migración: la borra
-- el dueño cuando confirme que ya no la necesita.
--
-- OJO si se revierte y se quiere REAPLICAR: el `CREATE TABLE` de abajo falla
-- con 42P07 (la tabla ya existe), porque el down no la borra. Antes de
-- reaplicar hay que renombrarla:
--
--   ALTER TABLE "Consentimiento_duplicados_20261202"
--     RENAME TO "Consentimiento_duplicados_20261202_previo";
--
-- Así se conserva el respaldo anterior y la migración puede crear el nuevo.

-- 1) Respaldo de los sobrantes. Un sobrante es otra fila VIGENTE con la misma
--    llave; se conserva la más antigua por otorgado_at, created_at, id.
CREATE TABLE "Consentimiento_duplicados_20261202" AS
WITH ordenadas AS (
  SELECT
    c.*,
    ROW_NUMBER() OVER (
      PARTITION BY
        CASE WHEN c."contacto_id" IS NOT NULL THEN 'c' ELSE 'l' END,
        COALESCE(c."contacto_id", c."lead_id"),
        c."canal", c."finalidad", c."fuente"
      ORDER BY c."otorgado_at", c."created_at", c."id"
    ) AS posicion,
    FIRST_VALUE(c."id") OVER (
      PARTITION BY
        CASE WHEN c."contacto_id" IS NOT NULL THEN 'c' ELSE 'l' END,
        COALESCE(c."contacto_id", c."lead_id"),
        c."canal", c."finalidad", c."fuente"
      ORDER BY c."otorgado_at", c."created_at", c."id"
    ) AS conservada_id
  FROM "Consentimiento" c
  WHERE c."revocado_at" IS NULL
    AND (c."contacto_id" IS NOT NULL OR c."lead_id" IS NOT NULL)
)
SELECT
  "id", "created_at", "contacto_id", "lead_id", "canal", "finalidad",
  "otorgado_at", "revocado_at", "version_aviso", "fuente", "evidencia",
  "conservada_id",
  'duplicado vigente; se conservó la fila más antigua'::TEXT AS "motivo",
  NOW() AS "respaldado_at"
FROM ordenadas
WHERE "posicion" > 1;

-- 1b) CREATE TABLE AS SELECT no copia restricciones: se las ponemos, para que
--     el respaldo sea una tabla de verdad y el esquema no quede desalineado.
ALTER TABLE "Consentimiento_duplicados_20261202"
  ALTER COLUMN "id" SET NOT NULL,
  ALTER COLUMN "created_at" SET NOT NULL,
  ALTER COLUMN "canal" SET NOT NULL,
  ALTER COLUMN "finalidad" SET NOT NULL,
  ALTER COLUMN "otorgado_at" SET NOT NULL,
  ALTER COLUMN "fuente" SET NOT NULL,
  ALTER COLUMN "conservada_id" SET NOT NULL,
  ALTER COLUMN "motivo" SET NOT NULL,
  ALTER COLUMN "respaldado_at" SET NOT NULL,
  ALTER COLUMN "respaldado_at" TYPE TIMESTAMP(3);

ALTER TABLE "Consentimiento_duplicados_20261202"
  ADD CONSTRAINT "Consentimiento_duplicados_20261202_pkey" PRIMARY KEY ("id");

-- 2) Recién ahora salen de la tabla, y solo las que están respaldadas.
DELETE FROM "Consentimiento"
WHERE "id" IN (SELECT "id" FROM "Consentimiento_duplicados_20261202");

-- 3) Los índices. Son parciales, así que Prisma no los expresa y viven solo
--    aquí: una fila revocada no compite con la vigente del mismo permiso.
CREATE UNIQUE INDEX "Consentimiento_vigente_contacto_key"
  ON "Consentimiento" ("contacto_id", "canal", "finalidad", "fuente")
  WHERE "revocado_at" IS NULL AND "contacto_id" IS NOT NULL;

CREATE UNIQUE INDEX "Consentimiento_vigente_lead_key"
  ON "Consentimiento" ("lead_id", "canal", "finalidad", "fuente")
  WHERE "revocado_at" IS NULL AND "contacto_id" IS NULL AND "lead_id" IS NOT NULL;
