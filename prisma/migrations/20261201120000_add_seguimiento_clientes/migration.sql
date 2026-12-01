-- Seguimiento de clientes (PR3): consentimiento por canal, tareas, borradores,
-- señales y el catálogo de módulos con su plan por cliente.
--
-- Aditiva y reversible: agrega columnas nullable (o con DEFAULT) y tablas
-- nuevas. No borra, no renombra y no cambia el tipo de nada que ya existiera.
-- `Lead.estado_pipeline` y `Lead.consentimiento_seguimiento_at` se quedan tal
-- cual: el eje del cliente pasa a ser ContactoComercial, pero lo de antes no
-- se toca ni se migra de forma destructiva.
--
-- OJO: esta migración NO mueve los consentimientos que ya existen. Eso lo hace
-- un paso aparte, idempotente y que se puede volver a correr:
--
--     pnpm agentes:backfill-consentimientos            (ensayo, no escribe)
--     pnpm agentes:backfill-consentimientos --aplicar  (escribe)
--
-- Hay que correrlo después de aplicar esta migración. Mientras no se corra,
-- `tieneConsentimiento` responde «no» para los leads viejos, así que Lisboa no
-- redacta nada para ellos: se queda del lado seguro.
--
-- Para revertirla (SQL down), en este orden por las llaves foráneas:
--   DROP TABLE "PlanModulo";
--   DROP TABLE "Plan";
--   DROP TABLE "Modulo";
--   DROP TABLE "SenalAgente";
--   DROP TABLE "Borrador";
--   DROP TABLE "TareaSeguimiento";
--   DROP TABLE "Consentimiento";
--   ALTER TABLE "EventoComercial" DROP COLUMN "autor_tipo", DROP COLUMN "autor_id";
--   ALTER TABLE "ContactoComercial"
--     DROP COLUMN "nombre_contacto", DROP COLUMN "trato", DROP COLUMN "origen_tipo",
--     DROP COLUMN "evento_nombre", DROP COLUMN "zona_horaria", DROP COLUMN "horario_preferido";
--   DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261201120000_add_seguimiento_clientes';

-- AlterTable
ALTER TABLE "ContactoComercial" ADD COLUMN     "evento_nombre" TEXT,
ADD COLUMN     "horario_preferido" TEXT,
ADD COLUMN     "nombre_contacto" TEXT,
ADD COLUMN     "origen_tipo" TEXT,
ADD COLUMN     "trato" TEXT,
ADD COLUMN     "zona_horaria" TEXT;

-- AlterTable
ALTER TABLE "EventoComercial" ADD COLUMN     "autor_id" TEXT,
ADD COLUMN     "autor_tipo" TEXT NOT NULL DEFAULT 'admin';

-- CreateTable
CREATE TABLE "Consentimiento" (
    "id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "contacto_id" TEXT,
    "lead_id" TEXT,
    "canal" TEXT NOT NULL,
    "finalidad" TEXT NOT NULL,
    "otorgado_at" TIMESTAMP(3) NOT NULL,
    "revocado_at" TIMESTAMP(3),
    "version_aviso" TEXT,
    "fuente" TEXT NOT NULL,
    "evidencia" TEXT,

    CONSTRAINT "Consentimiento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TareaSeguimiento" (
    "id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "contacto_id" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "vence_at" TIMESTAMP(3) NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'pendiente',
    "motivo" TEXT NOT NULL,
    "creada_por" TEXT NOT NULL,
    "origen_evento" TEXT,
    "resultado" TEXT,
    "completada_at" TIMESTAMP(3),
    "tarea_padre_id" TEXT,

    CONSTRAINT "TareaSeguimiento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Borrador" (
    "id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "tarea_id" TEXT,
    "contacto_id" TEXT NOT NULL,
    "canal" TEXT NOT NULL,
    "asunto" TEXT,
    "texto" TEXT NOT NULL,
    "variante_b" TEXT,
    "motivo" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'pendiente',
    "texto_final" TEXT,
    "nota_rechazo" TEXT,
    "autor_agente" TEXT NOT NULL,
    "request_id" TEXT,
    "aprobado_por" TEXT,
    "aprobado_at" TIMESTAMP(3),
    "enviado_at" TIMESTAMP(3),
    "enviado_por" TEXT,

    CONSTRAINT "Borrador_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SenalAgente" (
    "id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "agente" TEXT NOT NULL,
    "contacto_id" TEXT,
    "tarea_id" TEXT,
    "borrador_id" TEXT,
    "tipo" TEXT NOT NULL,
    "detalle" TEXT NOT NULL,
    "atendida_at" TIMESTAMP(3),
    "atendida_por" TEXT,

    CONSTRAINT "SenalAgente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Modulo" (
    "id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "clave" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "incluye" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "precio_centavos" INTEGER,
    "moneda" TEXT NOT NULL DEFAULT 'MXN',
    "periodicidad" TEXT,
    "orden_sugerido" INTEGER,
    "activo" BOOLEAN NOT NULL DEFAULT false,
    "service_id" TEXT,

    CONSTRAINT "Modulo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Plan" (
    "id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "contacto_id" TEXT NOT NULL,
    "lead_id" TEXT,
    "estado" TEXT NOT NULL DEFAULT 'propuesto',

    CONSTRAINT "Plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanModulo" (
    "id" TEXT NOT NULL,
    "plan_id" TEXT NOT NULL,
    "modulo_id" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'sugerido',
    "contratado_at" TIMESTAMP(3),
    "entregado_at" TIMESTAMP(3),
    "precio_acordado_centavos" INTEGER,

    CONSTRAINT "PlanModulo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Consentimiento_contacto_id_canal_finalidad_idx" ON "Consentimiento"("contacto_id", "canal", "finalidad");

-- CreateIndex
CREATE INDEX "Consentimiento_lead_id_idx" ON "Consentimiento"("lead_id");

-- CreateIndex
CREATE INDEX "TareaSeguimiento_estado_vence_at_idx" ON "TareaSeguimiento"("estado", "vence_at");

-- CreateIndex
CREATE UNIQUE INDEX "TareaSeguimiento_contacto_id_tipo_origen_evento_key" ON "TareaSeguimiento"("contacto_id", "tipo", "origen_evento");

-- CreateIndex
CREATE UNIQUE INDEX "Borrador_request_id_key" ON "Borrador"("request_id");

-- CreateIndex
CREATE INDEX "Borrador_estado_created_at_idx" ON "Borrador"("estado", "created_at");

-- CreateIndex
CREATE INDEX "Borrador_contacto_id_canal_estado_idx" ON "Borrador"("contacto_id", "canal", "estado");

-- CreateIndex
CREATE INDEX "SenalAgente_atendida_at_created_at_idx" ON "SenalAgente"("atendida_at", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "Modulo_clave_key" ON "Modulo"("clave");

-- CreateIndex
CREATE UNIQUE INDEX "Plan_contacto_id_key" ON "Plan"("contacto_id");

-- CreateIndex
CREATE UNIQUE INDEX "PlanModulo_plan_id_modulo_id_key" ON "PlanModulo"("plan_id", "modulo_id");

-- AddForeignKey
ALTER TABLE "Consentimiento" ADD CONSTRAINT "Consentimiento_contacto_id_fkey" FOREIGN KEY ("contacto_id") REFERENCES "ContactoComercial"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TareaSeguimiento" ADD CONSTRAINT "TareaSeguimiento_contacto_id_fkey" FOREIGN KEY ("contacto_id") REFERENCES "ContactoComercial"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Borrador" ADD CONSTRAINT "Borrador_tarea_id_fkey" FOREIGN KEY ("tarea_id") REFERENCES "TareaSeguimiento"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Borrador" ADD CONSTRAINT "Borrador_contacto_id_fkey" FOREIGN KEY ("contacto_id") REFERENCES "ContactoComercial"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SenalAgente" ADD CONSTRAINT "SenalAgente_borrador_id_fkey" FOREIGN KEY ("borrador_id") REFERENCES "Borrador"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Plan" ADD CONSTRAINT "Plan_contacto_id_fkey" FOREIGN KEY ("contacto_id") REFERENCES "ContactoComercial"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanModulo" ADD CONSTRAINT "PlanModulo_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "Plan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanModulo" ADD CONSTRAINT "PlanModulo_modulo_id_fkey" FOREIGN KEY ("modulo_id") REFERENCES "Modulo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


