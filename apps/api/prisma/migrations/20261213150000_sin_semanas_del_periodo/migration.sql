-- Los periodos académicos dejan de guardar semanas, y la plantilla guardada deja de ofrecer el dato «Semanas de clase del período» (semanas_periodo). Una sola transacción: si algo falla no se aplica nada. plantilla_modificada_en se guarda y se restaura para que no cuente como cambio de plantilla.
BEGIN;

CREATE TEMP TABLE sin_semanas_periodo_marca ON COMMIT DROP AS
SELECT plantilla_id, plantilla_modificada_en FROM public.plantilla_silabo;

ALTER TABLE public.periodos_academicos DROP COLUMN IF EXISTS cantidad_semanas_lectivas;

UPDATE public.plantilla_silabo
SET definicion_plantilla = regexp_replace(
    regexp_replace(
        regexp_replace(
            definicion_plantilla::text,
            '"semanas_periodo"\s*:\s*\{[^{}]*\}\s*,\s*', ''
        ),
        '\s*,\s*"semanas_periodo"\s*:\s*\{[^{}]*\}', ''
    ),
    '"semanas_periodo"\s*:\s*\{[^{}]*\}', ''
)::json
WHERE json_typeof(definicion_plantilla) = 'object'
    AND definicion_plantilla #> '{variables,semanas_periodo}' IS NOT NULL;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM public.plantilla_silabo
        WHERE definicion_plantilla::text LIKE '%semanas_periodo%'
            OR formulario_plantilla::text LIKE '%semanas_periodo%'
    ) THEN
        RAISE EXCEPTION 'La plantilla todavía usa semanas_periodo en una regla o un campo: quítelo desde el editor antes de migrar';
    END IF;
END $$;

UPDATE public.plantilla_silabo p SET plantilla_modificada_en = m.plantilla_modificada_en
FROM sin_semanas_periodo_marca m
WHERE m.plantilla_id = p.plantilla_id
    AND p.plantilla_modificada_en IS DISTINCT FROM m.plantilla_modificada_en;

COMMIT;
