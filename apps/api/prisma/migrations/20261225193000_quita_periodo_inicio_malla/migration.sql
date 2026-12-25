-- El periodo en que empezó a aplicarse una malla nunca se llegó a llenar ni a mostrar. Su clave foránea y su índice se van con la columna.
BEGIN;

SET LOCAL lock_timeout = '15s';

ALTER TABLE "mallas" DROP COLUMN "periodo_academico_inicio_id";

COMMIT;
