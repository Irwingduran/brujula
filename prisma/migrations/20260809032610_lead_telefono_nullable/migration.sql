-- DATA-012: el teléfono pasa a capturarse de forma opcional, después de
-- que el resultado ya es visible (DEC-004). Ensanchamiento no destructivo:
-- las filas existentes conservan su valor actual.
ALTER TABLE "Lead" ALTER COLUMN "telefono" DROP NOT NULL;
