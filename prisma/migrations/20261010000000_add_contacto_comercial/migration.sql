-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "diagnostico_email_claimed_at" TIMESTAMP(3),
ADD COLUMN     "llamada_confirmada_at" TIMESTAMP(3),
ADD COLUMN     "llamada_solicitada_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "ContactoComercial" (
    "id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,
    "nombre" TEXT NOT NULL,
    "negocio" TEXT NOT NULL,
    "origen" TEXT NOT NULL,
    "email" TEXT,
    "telefono" TEXT,
    "canal" TEXT NOT NULL DEFAULT 'sin_canal',
    "etapa" TEXT NOT NULL DEFAULT 'contacto_inicial',
    "siguiente_accion" TEXT,
    "siguiente_tipo" TEXT,
    "siguiente_fecha" TIMESTAMP(3),
    "llamada_confirmada_at" TIMESTAMP(3),
    "lead_id" TEXT,
    "wizard_session_id" TEXT,

    CONSTRAINT "ContactoComercial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventoComercial" (
    "id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "contacto_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tipo" TEXT NOT NULL,
    "nota" TEXT NOT NULL,
    "estado" JSONB NOT NULL,

    CONSTRAINT "EventoComercial_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ContactoComercial_lead_id_key" ON "ContactoComercial"("lead_id");

-- CreateIndex
CREATE UNIQUE INDEX "ContactoComercial_wizard_session_id_key" ON "ContactoComercial"("wizard_session_id");

-- CreateIndex
CREATE INDEX "ContactoComercial_siguiente_fecha_idx" ON "ContactoComercial"("siguiente_fecha");

-- CreateIndex
CREATE INDEX "ContactoComercial_email_idx" ON "ContactoComercial"("email");

-- CreateIndex
CREATE INDEX "ContactoComercial_telefono_idx" ON "ContactoComercial"("telefono");

-- CreateIndex
CREATE UNIQUE INDEX "EventoComercial_request_id_key" ON "EventoComercial"("request_id");

-- CreateIndex
CREATE INDEX "EventoComercial_contacto_id_created_at_idx" ON "EventoComercial"("contacto_id", "created_at");

-- AddForeignKey
ALTER TABLE "ContactoComercial" ADD CONSTRAINT "ContactoComercial_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactoComercial" ADD CONSTRAINT "ContactoComercial_wizard_session_id_fkey" FOREIGN KEY ("wizard_session_id") REFERENCES "WizardSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoComercial" ADD CONSTRAINT "EventoComercial_contacto_id_fkey" FOREIGN KEY ("contacto_id") REFERENCES "ContactoComercial"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Las fechas antiguas eran aperturas/solicitudes, no reservas verificadas.
-- Se conserva el campo histórico y se exige confirmación explícita a futuro.
UPDATE "Lead" SET "llamada_solicitada_at" = "llamada_agendada_at"
WHERE "llamada_agendada_at" IS NOT NULL;
UPDATE "Lead" SET "estado_pipeline" = 'llamada_solicitada'
WHERE "estado_pipeline" = 'llamada_agendada';
-- Conservar la protección de los envíos ya registrados.
UPDATE "Lead" SET "diagnostico_email_claimed_at" = CURRENT_TIMESTAMP
WHERE "estado_pipeline" = 'email_enviado';
