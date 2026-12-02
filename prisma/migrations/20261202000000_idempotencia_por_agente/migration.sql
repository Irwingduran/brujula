-- Idempotencia por (agente, request_id), con reserva previa (PR B).
--
-- Cambia la llave primaria de "IdempotenciaAgente" EN EL SITIO (decisión
-- aprobada por el dueño el 2 dic 2026; no hay tabla V2). No borra columnas ni
-- datos: la llave nueva es menos restrictiva que la vieja, así que toda fila
-- existente la cumple. Agrega "estado" ('en_curso' | 'completada') y relaja
-- status_http y respuesta a NULL, porque la fila reservada todavía no los
-- tiene. Agrega índices por created_at para la purga de retención.
--
-- Correr `prisma migrate deploy` ANTES del deploy: el código nuevo no funciona
-- contra la llave vieja y el viejo no funciona contra la nueva.
--
-- Para revertirla (SQL down). Revierte primero el CÓDIGO y luego esto:
--   -- Solo es posible si ningún request_id lo usan dos agentes distintos:
--   --   SELECT "request_id" FROM "IdempotenciaAgente" GROUP BY 1 HAVING COUNT(*) > 1;
--   -- (si devuelve filas, borra las sobrantes antes de seguir)
--   DELETE FROM "IdempotenciaAgente" WHERE "estado" = 'en_curso';
--   DROP INDEX "AuditoriaAgente_created_at_idx";
--   DROP INDEX "IdempotenciaAgente_created_at_idx";
--   ALTER TABLE "IdempotenciaAgente" DROP CONSTRAINT "IdempotenciaAgente_estado_check";
--   ALTER TABLE "IdempotenciaAgente" DROP CONSTRAINT "IdempotenciaAgente_pkey";
--   ALTER TABLE "IdempotenciaAgente" ADD CONSTRAINT "IdempotenciaAgente_pkey" PRIMARY KEY ("request_id");
--   ALTER TABLE "IdempotenciaAgente" ALTER COLUMN "status_http" SET NOT NULL;
--   ALTER TABLE "IdempotenciaAgente" ALTER COLUMN "respuesta" SET NOT NULL;
--   ALTER TABLE "IdempotenciaAgente" DROP COLUMN "estado";
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261202000000_idempotencia_por_agente';

ALTER TABLE "IdempotenciaAgente" ADD COLUMN "estado" TEXT NOT NULL DEFAULT 'completada';

-- El CHECK no lo expresa Prisma; vive solo aquí, a propósito.
ALTER TABLE "IdempotenciaAgente"
  ADD CONSTRAINT "IdempotenciaAgente_estado_check" CHECK ("estado" IN ('en_curso', 'completada'));

ALTER TABLE "IdempotenciaAgente" ALTER COLUMN "status_http" DROP NOT NULL;
ALTER TABLE "IdempotenciaAgente" ALTER COLUMN "respuesta" DROP NOT NULL;

ALTER TABLE "IdempotenciaAgente" DROP CONSTRAINT "IdempotenciaAgente_pkey";
ALTER TABLE "IdempotenciaAgente" ADD CONSTRAINT "IdempotenciaAgente_pkey" PRIMARY KEY ("agente", "request_id");

CREATE INDEX "IdempotenciaAgente_created_at_idx" ON "IdempotenciaAgente"("created_at");

-- Para la purga de la bitácora (B3): hoy solo hay [agente, created_at] y
-- [request_id], y la purga filtra por created_at a secas.
CREATE INDEX "AuditoriaAgente_created_at_idx" ON "AuditoriaAgente"("created_at");
