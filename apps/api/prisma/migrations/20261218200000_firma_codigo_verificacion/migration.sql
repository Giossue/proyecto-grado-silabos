BEGIN;

ALTER TABLE "firmas_silabo" ADD COLUMN "codigo_verificacion" VARCHAR(20) NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 20);
CREATE UNIQUE INDEX "firmas_silabo_codigo_verificacion_unica" ON "firmas_silabo"("codigo_verificacion");

COMMIT;
