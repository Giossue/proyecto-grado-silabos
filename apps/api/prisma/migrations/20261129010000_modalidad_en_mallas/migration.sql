BEGIN;

ALTER TABLE "mallas" ADD COLUMN "modalidad_malla" varchar(20);

UPDATE "mallas" SET "modalidad_malla" = "carreras"."modalidad_carrera"
  FROM "carreras" WHERE "carreras"."carrera_id" = "mallas"."carrera_id";

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "mallas" WHERE "modalidad_malla" IS NULL) THEN
    RAISE EXCEPTION 'Hay mallas sin modalidad porque su carrera no la tiene; defínala antes de aplicar esta migración.';
  END IF;
END $$;

ALTER TABLE "mallas" ALTER COLUMN "modalidad_malla" SET NOT NULL;
ALTER TABLE "mallas"
  ADD CONSTRAINT "mallas_modalidad_check" CHECK ("modalidad_malla" IN ('presencial', 'hibrida', 'en_linea'));

ALTER TABLE "carreras" DROP COLUMN "modalidad_carrera";

COMMIT;
