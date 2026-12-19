BEGIN;

ALTER TABLE "usuarios" ADD COLUMN "cedula_usuario" VARCHAR(10);
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_cedula_formato_check" CHECK ("cedula_usuario" IS NULL OR "cedula_usuario" ~ '^[0-9]{10}$');
CREATE UNIQUE INDEX "usuarios_cedula_usuario_unica" ON "usuarios"("cedula_usuario");

COMMIT;
