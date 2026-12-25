-- Todo documento de apoyo que se pide es obligatorio: la columna que lo distinguía ya no hace falta.
BEGIN;

SET LOCAL lock_timeout = '15s';

ALTER TABLE "tipos_documento_apoyo" DROP COLUMN "tipo_obligatorio";

COMMIT;
