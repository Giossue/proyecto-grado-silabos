-- El dato del sistema fecha_revision pasa a llamarse «Fecha de revisión de coordinación», solo donde la plantilla conserva el nombre anterior; plantilla_modificada_en se guarda y se restaura para que no cuente como cambio de plantilla.
BEGIN;

CREATE TEMP TABLE nombre_fecha_revision_marca ON COMMIT DROP AS
SELECT plantilla_id, plantilla_modificada_en FROM public.plantilla_silabo;

UPDATE public.plantilla_silabo
SET definicion_plantilla = regexp_replace(
    definicion_plantilla::text,
    '("fecha_revision"\s*:\s*\{[^{}]*"label"\s*:\s*)"Fecha de aprobación de coordinación"',
    '\1"Fecha de revisión de coordinación"'
)::json
WHERE json_typeof(definicion_plantilla) = 'object'
    AND definicion_plantilla #>> '{variables,fecha_revision,label}' = 'Fecha de aprobación de coordinación';

UPDATE public.plantilla_silabo p SET plantilla_modificada_en = m.plantilla_modificada_en
FROM nombre_fecha_revision_marca m
WHERE m.plantilla_id = p.plantilla_id
    AND p.plantilla_modificada_en IS DISTINCT FROM m.plantilla_modificada_en;

COMMIT;
