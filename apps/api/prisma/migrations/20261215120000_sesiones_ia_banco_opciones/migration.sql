BEGIN;

ALTER TABLE "sesiones_ia" ADD COLUMN "carrera_id" uuid;
ALTER TABLE "sesiones_ia" ADD CONSTRAINT "sesiones_ia_carrera_id_fk" FOREIGN KEY ("carrera_id") REFERENCES "carreras" ("carrera_id") ON DELETE CASCADE;
ALTER TABLE "sesiones_ia" DROP CONSTRAINT "sesiones_ia_asunto_check";
ALTER TABLE "sesiones_ia" ADD CONSTRAINT "sesiones_ia_asunto_check" CHECK (num_nonnulls("silabo_id", "plantilla_id", "carrera_id") = 1);
CREATE UNIQUE INDEX "sesiones_ia_carrera_abierta_unica" ON "sesiones_ia" ("usuario_id", "carrera_id") WHERE "cerrada_en" IS NULL;
CREATE INDEX "sesiones_ia_carrera_id_idx" ON "sesiones_ia" ("carrera_id");

COMMIT;
