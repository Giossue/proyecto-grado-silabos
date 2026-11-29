ALTER TABLE "carreras" ADD COLUMN "numero_ciclos" smallint;

UPDATE "carreras" SET "numero_ciclos" = COALESCE(
    (SELECT max("numero_ciclos") FROM "mallas" WHERE "mallas"."carrera_id" = "carreras"."carrera_id" AND "mallas"."estado_malla" = 'vigente'),
    (SELECT max("numero_ciclos") FROM "mallas" WHERE "mallas"."carrera_id" = "carreras"."carrera_id"),
    9
);

ALTER TABLE "carreras" ALTER COLUMN "numero_ciclos" SET NOT NULL;
ALTER TABLE "carreras" ADD CONSTRAINT "carreras_numero_ciclos_check" CHECK (("numero_ciclos" >= 1) AND ("numero_ciclos" <= 30));
