-- Publicación de una visita por fuera: el diagnóstico ya calculado y congelado
-- que se comparte por enlace, con las capturas dentro. La página pública lee
-- `publicado_json` y nunca recalcula, para que un cambio en la lista de
-- criterios o en la fórmula no altere lo que el negocio ya vio.
-- `publicado_version` elige renderizador, como `Lead.pipeline_version` en el
-- resultado del wizard: un rediseño futuro no rompe los enlaces ya mandados.
ALTER TABLE "VisitaExterna"
  ADD COLUMN "publicado_at"      TIMESTAMP(3),
  ADD COLUMN "publicado_version" INTEGER,
  ADD COLUMN "publicado_json"    JSONB;

CREATE INDEX "VisitaExterna_publicado_at_idx" ON "VisitaExterna"("publicado_at");

-- PublicResultAccess se generaliza: un token puede apuntar a un Lead (como
-- hasta ahora) o a una VisitaExterna. Las filas existentes conservan su
-- `lead_id`, así que ningún enlace ya mandado cambia de comportamiento.
--
-- La invariante «exactamente uno de los dos destinos» se cumple en
-- lib/public-result-access.ts y no con un CHECK, para no pelear con la
-- detección de deriva de Prisma en migraciones futuras.
ALTER TABLE "PublicResultAccess"
  ALTER COLUMN "lead_id" DROP NOT NULL;

ALTER TABLE "PublicResultAccess"
  ADD COLUMN "visita_externa_id"   TEXT,
  ADD COLUMN "canal"               TEXT NOT NULL DEFAULT 'manual',
  ADD COLUMN "destinatario"        TEXT,
  ADD COLUMN "enviado_at"          TIMESTAMP(3),
  ADD COLUMN "primera_apertura_at" TIMESTAMP(3),
  ADD COLUMN "aperturas"           INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "PublicResultAccess"
  ADD CONSTRAINT "PublicResultAccess_visita_externa_id_fkey"
  FOREIGN KEY ("visita_externa_id") REFERENCES "VisitaExterna"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "PublicResultAccess_visita_externa_id_idx" ON "PublicResultAccess"("visita_externa_id");
