BEGIN;

ALTER TABLE "opciones_banco_carrera" ADD COLUMN "ciclos_opcion" jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE "opciones_banco_carrera" ADD COLUMN "asignaturas_opcion" jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE "opciones_banco_carrera" ADD CONSTRAINT "opciones_banco_carrera_ciclos_check" CHECK (jsonb_typeof("ciclos_opcion") = 'array');
ALTER TABLE "opciones_banco_carrera" ADD CONSTRAINT "opciones_banco_carrera_asignaturas_check" CHECK (jsonb_typeof("asignaturas_opcion") = 'array');

COMMIT;
