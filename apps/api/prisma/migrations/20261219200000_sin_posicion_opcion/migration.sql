-- La posición del grupo solo repetía el orden de creación (no hay forma de reordenar): los grupos se ordenan por creado_en.
BEGIN;

ALTER TABLE "opciones_banco_carrera" DROP COLUMN "posicion_opcion";

COMMIT;
