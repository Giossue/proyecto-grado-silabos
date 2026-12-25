-- Columnas que el código ya no lee ni escribe y que están vacías. Sus restricciones e índices se van con ellas.
BEGIN;

SET LOCAL lock_timeout = '15s';

ALTER TABLE "facultades" DROP COLUMN "bibliotecas_koha_facultad";
ALTER TABLE "revisiones_silabo" DROP COLUMN "correccion_destino";
ALTER TABLE "aprobaciones_silabo" DROP COLUMN "aprobacion_anterior_id";

COMMIT;
