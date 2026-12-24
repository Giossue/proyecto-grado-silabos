BEGIN;

ALTER TABLE "sesiones_ia" ADD COLUMN "silabo_anterior" jsonb;

ALTER TABLE "sesiones_ia" DROP CONSTRAINT "sesiones_ia_asunto_check";
ALTER TABLE "sesiones_ia" ADD CONSTRAINT "sesiones_ia_asunto_check" CHECK (num_nonnulls("silabo_id", "plantilla_id", "silabo_anterior") = 1);
ALTER TABLE "sesiones_ia" ADD CONSTRAINT "sesiones_ia_silabo_anterior_check" CHECK (
    "silabo_anterior" IS NULL
    OR (
        "cerrada_en" IS NOT NULL
        AND jsonb_typeof("silabo_anterior") = 'object'
        AND "silabo_anterior" ?& ARRAY['estado', 'motivo', 'fecha', 'silabo_id', 'paralelo_id', 'convocatoria_carrera_id', 'asignatura', 'codigo', 'paralelo', 'carrera_id', 'carrera', 'periodo_academico_id', 'periodo']
        AND coalesce("silabo_anterior" ->> 'estado' IN ('reiniciado', 'eliminado'), false)
    )
);

ALTER TABLE "sesiones_ia" DROP CONSTRAINT "sesiones_ia_silabo_id_fk";
ALTER TABLE "sesiones_ia" ADD CONSTRAINT "sesiones_ia_silabo_id_fk" FOREIGN KEY ("silabo_id") REFERENCES "silabos" ("silabo_id") ON DELETE RESTRICT;

COMMIT;
