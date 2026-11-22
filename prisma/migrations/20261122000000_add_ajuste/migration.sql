-- Interruptores de operación cambiables desde el admin sin redeploy.
-- El primero: validacion_automatica (encargo a Valente al llegar la visita).
-- Sin fila = el valor por defecto del código; no se siembra nada aquí.
CREATE TABLE "Ajuste" (
  "clave"      TEXT         NOT NULL,
  "valor"      TEXT         NOT NULL,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "Ajuste_pkey" PRIMARY KEY ("clave")
);
