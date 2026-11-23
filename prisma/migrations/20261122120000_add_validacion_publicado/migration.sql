-- El resultado del validador pasa de lectura paralela a diagnóstico visible:
-- publicado_at marca el momento en que se volvió lo que ve el negocio.
-- aviso_admin_at deja constancia del único correo al admin por validación
-- (timeout de espera, en_espera o resultado sin componentes).
ALTER TABLE "Validacion" ADD COLUMN "publicado_at" TIMESTAMP(3);
ALTER TABLE "Validacion" ADD COLUMN "aviso_admin_at" TIMESTAMP(3);
