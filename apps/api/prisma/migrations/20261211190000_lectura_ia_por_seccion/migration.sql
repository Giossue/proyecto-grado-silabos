BEGIN;

CREATE OR REPLACE FUNCTION public.formulario_sin_lectura_ia(formulario jsonb) RETURNS jsonb
    LANGUAGE sql IMMUTABLE
    AS $$
    SELECT jsonb_set(
        formulario,
        '{secciones}',
        COALESCE((
            SELECT jsonb_agg(
                CASE WHEN jsonb_typeof(seccion -> 'preguntas') = 'array' THEN jsonb_set(
                    seccion - 'ia_puede_leer',
                    '{preguntas}',
                    COALESCE((
                        SELECT jsonb_agg(pregunta - 'ia_puede_leer' ORDER BY orden_pregunta)
                        FROM jsonb_array_elements(seccion -> 'preguntas') WITH ORDINALITY AS p(pregunta, orden_pregunta)
                    ), '[]'::jsonb)
                ) ELSE seccion END
                ORDER BY orden_seccion
            )
            FROM jsonb_array_elements(formulario -> 'secciones') WITH ORDINALITY AS s(seccion, orden_seccion)
        ), '[]'::jsonb)
    )
$$;

UPDATE public.plantilla_silabo
SET formulario_plantilla = jsonb_set(
    formulario_plantilla,
    '{secciones}',
    (
        SELECT jsonb_agg(seccion || '{"ia_puede_leer": true}'::jsonb ORDER BY orden)
        FROM jsonb_array_elements(public.formulario_sin_lectura_ia(formulario_plantilla) -> 'secciones') WITH ORDINALITY AS s(seccion, orden)
    )
)
WHERE jsonb_array_length(formulario_plantilla -> 'secciones') > 0;

COMMIT;
