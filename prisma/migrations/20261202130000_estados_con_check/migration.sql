-- Los estados del seguimiento, como restricciones CHECK.
--
-- Por qué: todos los estados que entraron con el PR3 son TEXT libre con el
-- significado en un comentario, así que nada impide guardar "aprovado" o
-- "Pendiente". En cuanto Lisboa empiece a escribir (PR4) iba a pasar, y un
-- estado mal escrito no falla de forma visible: simplemente desaparece de las
-- listas que filtran por él.
--
-- Por qué CHECK y no un enum de Postgres: convertir TEXT a enum cambia el tipo
-- de la columna, y eso está fuera de las reglas (y obliga a una migración por
-- cada valor nuevo). Un CHECK se quita con DROP CONSTRAINT y no toca los datos.
--
-- Cada restricción se crea NOT VALID y después se valida. Ojo con lo que eso
-- ahorra y lo que no: Prisma corre toda la migración en UNA transacción, así
-- que el ADD y el VALIDATE caen juntos y el bloqueo dura lo mismo que si se
-- validara de una. La ventaja real del par es otra: el VALIDATE falla por
-- separado y señala exactamente qué restricción tiene filas fuera de lista.
-- (Para aprovechar el bloqueo corto de verdad habría que correr el ADD y el
-- VALIDATE en migraciones distintas, que es más de lo que este caso amerita:
-- estas tablas están prácticamente vacías.)
--
-- Si la validación falla hay filas fuera de lista: la migración se DETIENE a
-- propósito. No se "arreglan" en silencio; el dueño decide qué hacer con ellas.
--
-- Y cuando eso pasa, Prisma revierte la transacción y deja la migración
-- marcada como FALLIDA, así que no basta con corregir los datos y reintentar.
-- Después de corregirlos hay que decirle que la dé por revertida:
--
--   pnpm exec prisma migrate resolve --rolled-back 20261202130000_estados_con_check
--
-- y volver a correr `prisma migrate deploy`.
--
-- Las listas viven también en lib/agentes/estados.ts y en
-- lib/agentes/consentimiento.ts; hay una prueba que compara las dos y falla si
-- se desalinean.
--
-- Un CHECK ignora los NULL, así que las columnas anulables (trato,
-- origen_tipo, periodicidad) no necesitan `OR ... IS NULL`.
--
-- ANTES de aplicarla en producción, correr estas consultas (solo lectura) y
-- revisar el resultado. Cada una debe devolver cero filas:
--
--   SELECT "canal", COUNT(*) FROM "Consentimiento" WHERE "canal" IS NOT NULL AND "canal" NOT IN ('whatsapp', 'email') GROUP BY 1;
--   SELECT "finalidad", COUNT(*) FROM "Consentimiento" WHERE "finalidad" IS NOT NULL AND "finalidad" NOT IN ('seguimiento_plan') GROUP BY 1;
--   SELECT "fuente", COUNT(*) FROM "Consentimiento" WHERE "fuente" IS NOT NULL AND "fuente" NOT IN ('wizard', 'evento', 'admin', 'migracion', 'baja_admin') GROUP BY 1;
--   SELECT "tipo", COUNT(*) FROM "TareaSeguimiento" WHERE "tipo" IS NOT NULL AND "tipo" NOT IN ('post_diagnostico', 'sin_respuesta', 'posventa', 'reactivacion') GROUP BY 1;
--   SELECT "estado", COUNT(*) FROM "TareaSeguimiento" WHERE "estado" IS NOT NULL AND "estado" NOT IN ('pendiente', 'en_proceso', 'completada', 'cancelada') GROUP BY 1;
--   SELECT "canal", COUNT(*) FROM "Borrador" WHERE "canal" IS NOT NULL AND "canal" NOT IN ('whatsapp', 'email') GROUP BY 1;
--   SELECT "estado", COUNT(*) FROM "Borrador" WHERE "estado" IS NOT NULL AND "estado" NOT IN ('pendiente', 'aprobado', 'editado', 'rechazado', 'enviado', 'descartado') GROUP BY 1;
--   SELECT "autor_agente", COUNT(*) FROM "Borrador" WHERE "autor_agente" IS NOT NULL AND "autor_agente" NOT IN ('lisboa', 'admin') GROUP BY 1;
--   SELECT "tipo", COUNT(*) FROM "SenalAgente" WHERE "tipo" IS NOT NULL AND "tipo" NOT IN ('sin_consentimiento', 'dato_faltante', 'en_riesgo', 'listo_siguiente_modulo', 'requiere_humano', 'otro') GROUP BY 1;
--   SELECT "periodicidad", COUNT(*) FROM "Modulo" WHERE "periodicidad" IS NOT NULL AND "periodicidad" NOT IN ('unico', 'mensual') GROUP BY 1;
--   SELECT "estado", COUNT(*) FROM "Plan" WHERE "estado" IS NOT NULL AND "estado" NOT IN ('propuesto', 'activo', 'pausado', 'cerrado') GROUP BY 1;
--   SELECT "estado", COUNT(*) FROM "PlanModulo" WHERE "estado" IS NOT NULL AND "estado" NOT IN ('sugerido', 'contratado', 'en_curso', 'entregado', 'cancelado') GROUP BY 1;
--   SELECT "trato", COUNT(*) FROM "ContactoComercial" WHERE "trato" IS NOT NULL AND "trato" NOT IN ('tu', 'usted') GROUP BY 1;
--   SELECT "origen_tipo", COUNT(*) FROM "ContactoComercial" WHERE "origen_tipo" IS NOT NULL AND "origen_tipo" NOT IN ('web', 'evento', 'referido') GROUP BY 1;
--   SELECT "autor_tipo", COUNT(*) FROM "EventoComercial" WHERE "autor_tipo" IS NOT NULL AND "autor_tipo" NOT IN ('admin', 'agente', 'sistema') GROUP BY 1;
--
-- Correr `prisma migrate deploy` ANTES del deploy.
--
-- Para revertirla (SQL down):
--   ALTER TABLE "Consentimiento" DROP CONSTRAINT "Consentimiento_canal_check";
--   ALTER TABLE "Consentimiento" DROP CONSTRAINT "Consentimiento_finalidad_check";
--   ALTER TABLE "Consentimiento" DROP CONSTRAINT "Consentimiento_fuente_check";
--   ALTER TABLE "TareaSeguimiento" DROP CONSTRAINT "TareaSeguimiento_tipo_check";
--   ALTER TABLE "TareaSeguimiento" DROP CONSTRAINT "TareaSeguimiento_estado_check";
--   ALTER TABLE "Borrador" DROP CONSTRAINT "Borrador_canal_check";
--   ALTER TABLE "Borrador" DROP CONSTRAINT "Borrador_estado_check";
--   ALTER TABLE "Borrador" DROP CONSTRAINT "Borrador_autor_agente_check";
--   ALTER TABLE "SenalAgente" DROP CONSTRAINT "SenalAgente_tipo_check";
--   ALTER TABLE "Modulo" DROP CONSTRAINT "Modulo_periodicidad_check";
--   ALTER TABLE "Plan" DROP CONSTRAINT "Plan_estado_check";
--   ALTER TABLE "PlanModulo" DROP CONSTRAINT "PlanModulo_estado_check";
--   ALTER TABLE "ContactoComercial" DROP CONSTRAINT "ContactoComercial_trato_check";
--   ALTER TABLE "ContactoComercial" DROP CONSTRAINT "ContactoComercial_origen_tipo_check";
--   ALTER TABLE "EventoComercial" DROP CONSTRAINT "EventoComercial_autor_tipo_check";
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261202130000_estados_con_check';

ALTER TABLE "Consentimiento"
  ADD CONSTRAINT "Consentimiento_canal_check" CHECK ("canal" IN ('whatsapp', 'email')) NOT VALID;
ALTER TABLE "Consentimiento" VALIDATE CONSTRAINT "Consentimiento_canal_check";

ALTER TABLE "Consentimiento"
  ADD CONSTRAINT "Consentimiento_finalidad_check" CHECK ("finalidad" IN ('seguimiento_plan')) NOT VALID;
ALTER TABLE "Consentimiento" VALIDATE CONSTRAINT "Consentimiento_finalidad_check";

ALTER TABLE "Consentimiento"
  ADD CONSTRAINT "Consentimiento_fuente_check" CHECK ("fuente" IN ('wizard', 'evento', 'admin', 'migracion', 'baja_admin')) NOT VALID;
ALTER TABLE "Consentimiento" VALIDATE CONSTRAINT "Consentimiento_fuente_check";

ALTER TABLE "TareaSeguimiento"
  ADD CONSTRAINT "TareaSeguimiento_tipo_check" CHECK ("tipo" IN ('post_diagnostico', 'sin_respuesta', 'posventa', 'reactivacion')) NOT VALID;
ALTER TABLE "TareaSeguimiento" VALIDATE CONSTRAINT "TareaSeguimiento_tipo_check";

ALTER TABLE "TareaSeguimiento"
  ADD CONSTRAINT "TareaSeguimiento_estado_check" CHECK ("estado" IN ('pendiente', 'en_proceso', 'completada', 'cancelada')) NOT VALID;
ALTER TABLE "TareaSeguimiento" VALIDATE CONSTRAINT "TareaSeguimiento_estado_check";

ALTER TABLE "Borrador"
  ADD CONSTRAINT "Borrador_canal_check" CHECK ("canal" IN ('whatsapp', 'email')) NOT VALID;
ALTER TABLE "Borrador" VALIDATE CONSTRAINT "Borrador_canal_check";

ALTER TABLE "Borrador"
  ADD CONSTRAINT "Borrador_estado_check" CHECK ("estado" IN ('pendiente', 'aprobado', 'editado', 'rechazado', 'enviado', 'descartado')) NOT VALID;
ALTER TABLE "Borrador" VALIDATE CONSTRAINT "Borrador_estado_check";

ALTER TABLE "Borrador"
  ADD CONSTRAINT "Borrador_autor_agente_check" CHECK ("autor_agente" IN ('lisboa', 'admin')) NOT VALID;
ALTER TABLE "Borrador" VALIDATE CONSTRAINT "Borrador_autor_agente_check";

ALTER TABLE "SenalAgente"
  ADD CONSTRAINT "SenalAgente_tipo_check" CHECK ("tipo" IN ('sin_consentimiento', 'dato_faltante', 'en_riesgo', 'listo_siguiente_modulo', 'requiere_humano', 'otro')) NOT VALID;
ALTER TABLE "SenalAgente" VALIDATE CONSTRAINT "SenalAgente_tipo_check";

ALTER TABLE "Modulo"
  ADD CONSTRAINT "Modulo_periodicidad_check" CHECK ("periodicidad" IN ('unico', 'mensual')) NOT VALID;
ALTER TABLE "Modulo" VALIDATE CONSTRAINT "Modulo_periodicidad_check";

ALTER TABLE "Plan"
  ADD CONSTRAINT "Plan_estado_check" CHECK ("estado" IN ('propuesto', 'activo', 'pausado', 'cerrado')) NOT VALID;
ALTER TABLE "Plan" VALIDATE CONSTRAINT "Plan_estado_check";

ALTER TABLE "PlanModulo"
  ADD CONSTRAINT "PlanModulo_estado_check" CHECK ("estado" IN ('sugerido', 'contratado', 'en_curso', 'entregado', 'cancelado')) NOT VALID;
ALTER TABLE "PlanModulo" VALIDATE CONSTRAINT "PlanModulo_estado_check";

ALTER TABLE "ContactoComercial"
  ADD CONSTRAINT "ContactoComercial_trato_check" CHECK ("trato" IN ('tu', 'usted')) NOT VALID;
ALTER TABLE "ContactoComercial" VALIDATE CONSTRAINT "ContactoComercial_trato_check";

ALTER TABLE "ContactoComercial"
  ADD CONSTRAINT "ContactoComercial_origen_tipo_check" CHECK ("origen_tipo" IN ('web', 'evento', 'referido')) NOT VALID;
ALTER TABLE "ContactoComercial" VALIDATE CONSTRAINT "ContactoComercial_origen_tipo_check";

ALTER TABLE "EventoComercial"
  ADD CONSTRAINT "EventoComercial_autor_tipo_check" CHECK ("autor_tipo" IN ('admin', 'agente', 'sistema')) NOT VALID;
ALTER TABLE "EventoComercial" VALIDATE CONSTRAINT "EventoComercial_autor_tipo_check";
