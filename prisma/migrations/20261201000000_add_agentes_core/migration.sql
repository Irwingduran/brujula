-- Núcleo de agentes (PR2, parte 1): credenciales, bitácora e idempotencia.
--
-- Aditiva y reversible: solo crea tablas e índices nuevos. No toca ninguna
-- columna existente, así que el código de antes sigue funcionando igual y
-- Kioto y Estocolmo pueden seguir autenticándose por variable de entorno
-- mientras se emiten sus credenciales.
--
-- Para revertirla (SQL down), en este orden por las llaves foráneas:
--   DROP TABLE "IdempotenciaAgente";
--   DROP TABLE "AuditoriaAgente";
--   DROP TABLE "AgenteCredencial";
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261201000000_add_agentes_core';

-- Credencial de un agente. El token en claro nunca se guarda: solo su hash.
CREATE TABLE "AgenteCredencial" (
  "id"           TEXT         NOT NULL,
  "created_at"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"   TIMESTAMP(3) NOT NULL,
  "agente"       TEXT         NOT NULL,
  "nombre"       TEXT         NOT NULL,
  "token_hash"   TEXT         NOT NULL,
  "prefijo"      TEXT         NOT NULL,
  "permisos"     TEXT[]       DEFAULT ARRAY[]::TEXT[],
  "activo"       BOOLEAN      NOT NULL DEFAULT true,
  "expira_at"    TIMESTAMP(3),
  "last_used_at" TIMESTAMP(3),
  "creada_por"   TEXT,
  "revocada_at"  TIMESTAMP(3),

  CONSTRAINT "AgenteCredencial_pkey" PRIMARY KEY ("id")
);

-- El hash es la llave de búsqueda en cada petición: único e indexado.
CREATE UNIQUE INDEX "AgenteCredencial_token_hash_key" ON "AgenteCredencial"("token_hash");
CREATE INDEX "AgenteCredencial_agente_activo_idx" ON "AgenteCredencial"("agente", "activo");

-- Bitácora de cada llamada, aceptada o rechazada. Apéndice: no se edita.
CREATE TABLE "AuditoriaAgente" (
  "id"            TEXT         NOT NULL,
  "created_at"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "agente"        TEXT         NOT NULL,
  "credencial_id" TEXT,
  "accion"        TEXT         NOT NULL,
  "recurso"       TEXT,
  "request_id"    TEXT,
  "resultado"     TEXT         NOT NULL,
  "status_http"   INTEGER,
  "detalle"       JSONB,
  "ip"            TEXT,

  CONSTRAINT "AuditoriaAgente_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AuditoriaAgente_agente_created_at_idx" ON "AuditoriaAgente"("agente", "created_at");
CREATE INDEX "AuditoriaAgente_request_id_idx" ON "AuditoriaAgente"("request_id");

-- Revocar una credencial no debe borrar su historial: la referencia se queda
-- en NULL y la bitácora conserva el agente y la acción.
ALTER TABLE "AuditoriaAgente"
  ADD CONSTRAINT "AuditoriaAgente_credencial_id_fkey"
  FOREIGN KEY ("credencial_id") REFERENCES "AgenteCredencial"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Idempotencia de las escrituras: mismo request_id con el mismo cuerpo
-- devuelve la respuesta guardada; con otro cuerpo, conflicto.
CREATE TABLE "IdempotenciaAgente" (
  "request_id"  TEXT         NOT NULL,
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "agente"      TEXT         NOT NULL,
  "accion"      TEXT         NOT NULL,
  "input_hash"  TEXT         NOT NULL,
  "status_http" INTEGER      NOT NULL,
  "respuesta"   JSONB        NOT NULL,

  CONSTRAINT "IdempotenciaAgente_pkey" PRIMARY KEY ("request_id")
);
