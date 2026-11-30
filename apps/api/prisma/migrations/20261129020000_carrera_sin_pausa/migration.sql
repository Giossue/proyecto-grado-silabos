BEGIN;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "convocatorias_carreras"
    WHERE "estado_convocatoria_carrera" = 'pausado' OR "estado_previo_cierre_convocatoria_carrera" = 'pausado'
  ) THEN
    RAISE EXCEPTION 'Hay procesos de sílabos de carrera en pausa. Reanúdelos desde el sistema, con la versión anterior, antes de aplicar esta migración.';
  END IF;
END $$;

ALTER TABLE "convocatorias_carreras" DROP CONSTRAINT "convocatorias_carreras_estado_check";
ALTER TABLE "convocatorias_carreras" DROP CONSTRAINT "convocatorias_carreras_estado_previo_cierre_check";

ALTER TABLE "convocatorias_carreras" ADD CONSTRAINT "convocatorias_carreras_estado_check"
  CHECK ("estado_convocatoria_carrera" IN ('preparacion', 'abierto', 'cerrado'));
ALTER TABLE "convocatorias_carreras" ADD CONSTRAINT "convocatorias_carreras_estado_previo_cierre_check"
  CHECK (
    "estado_previo_cierre_convocatoria_carrera" IS NULL
    OR ("estado_convocatoria_carrera" = 'cerrado' AND "estado_previo_cierre_convocatoria_carrera" = 'abierto')
  );

COMMIT;
