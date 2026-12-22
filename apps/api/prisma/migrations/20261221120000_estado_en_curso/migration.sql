-- El estado «abierto» de los procesos de sílabos pasa a llamarse «en_curso», como en pantalla.
BEGIN;

ALTER TABLE "convocatorias_universidad" DROP CONSTRAINT "convocatorias_universidad_estado_check";
ALTER TABLE "convocatorias_carreras" DROP CONSTRAINT "convocatorias_carreras_estado_check";
ALTER TABLE "convocatorias_carreras" DROP CONSTRAINT "convocatorias_carreras_estado_previo_cierre_check";
DROP INDEX "convocatorias_universidad_en_curso_unica";

UPDATE "convocatorias_universidad" SET "estado_convocatoria_universidad" = 'en_curso'
  WHERE "estado_convocatoria_universidad" = 'abierto';
UPDATE "convocatorias_carreras" SET "estado_convocatoria_carrera" = 'en_curso'
  WHERE "estado_convocatoria_carrera" = 'abierto';
UPDATE "convocatorias_carreras" SET "estado_previo_cierre_convocatoria_carrera" = 'en_curso'
  WHERE "estado_previo_cierre_convocatoria_carrera" = 'abierto';

ALTER TABLE "convocatorias_universidad" ALTER COLUMN "estado_convocatoria_universidad" SET DEFAULT 'en_curso';
ALTER TABLE "convocatorias_universidad" ADD CONSTRAINT "convocatorias_universidad_estado_check"
  CHECK ("estado_convocatoria_universidad" IN ('en_curso', 'pausado', 'cerrado'));
ALTER TABLE "convocatorias_carreras" ADD CONSTRAINT "convocatorias_carreras_estado_check"
  CHECK ("estado_convocatoria_carrera" IN ('preparacion', 'en_curso', 'cerrado'));
ALTER TABLE "convocatorias_carreras" ADD CONSTRAINT "convocatorias_carreras_estado_previo_cierre_check"
  CHECK (
    "estado_previo_cierre_convocatoria_carrera" IS NULL
    OR ("estado_convocatoria_carrera" = 'cerrado' AND "estado_previo_cierre_convocatoria_carrera" = 'en_curso')
  );
CREATE UNIQUE INDEX "convocatorias_universidad_en_curso_unica" ON "convocatorias_universidad" ((1))
  WHERE "estado_convocatoria_universidad" IN ('en_curso', 'pausado');

COMMIT;
