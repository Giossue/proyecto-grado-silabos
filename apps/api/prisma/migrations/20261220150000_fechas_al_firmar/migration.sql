-- Las fechas del sílabo se eligen al firmar: la de entrega (docente) queda con su firma y la de verificación (Biblioteca) con su verificación. La pregunta «Fecha de entrega» sale del formulario; lo ya respondido no se borra. plantilla_modificada_en se guarda y se restaura para que no cuente como cambio de plantilla.
BEGIN;

ALTER TABLE public.firmas_silabo ADD COLUMN fecha_firma date;
ALTER TABLE public.envios_biblioteca ADD COLUMN fecha_verificacion date;

CREATE TEMP TABLE fechas_al_firmar_marca ON COMMIT DROP AS
SELECT plantilla_id, plantilla_modificada_en FROM public.plantilla_silabo;

UPDATE public.plantilla_silabo
SET formulario_plantilla = jsonb_set(
    formulario_plantilla,
    '{secciones}',
    (
        SELECT COALESCE(jsonb_agg(
            CASE WHEN s ? 'preguntas' THEN jsonb_set(
                s,
                '{preguntas}',
                COALESCE((
                    SELECT jsonb_agg(q ORDER BY qo)
                    FROM jsonb_array_elements(s -> 'preguntas') WITH ORDINALITY AS u(q, qo)
                    WHERE q ->> 'clave' IS DISTINCT FROM 'fecha_entrega'
                ), '[]'::jsonb)
            ) ELSE s END
            ORDER BY so
        ), '[]'::jsonb)
        FROM jsonb_array_elements(formulario_plantilla -> 'secciones') WITH ORDINALITY AS t(s, so)
    )
)
WHERE jsonb_path_exists(formulario_plantilla, '$.secciones[*].preguntas[*] ? (@.clave == "fecha_entrega")');

UPDATE public.plantilla_silabo
SET formulario_plantilla = jsonb_set(
    formulario_plantilla,
    '{secciones}',
    (
        SELECT COALESCE(jsonb_agg(s ORDER BY so), '[]'::jsonb)
        FROM jsonb_array_elements(formulario_plantilla -> 'secciones') WITH ORDINALITY AS t(s, so)
        WHERE NOT (s ->> 'clave' = 'revision_aprobacion' AND jsonb_array_length(COALESCE(s -> 'preguntas', '[]'::jsonb)) = 0)
    )
)
WHERE jsonb_path_exists(formulario_plantilla, '$.secciones[*] ? (@.clave == "revision_aprobacion")');

UPDATE public.plantilla_silabo p SET plantilla_modificada_en = m.plantilla_modificada_en
FROM fechas_al_firmar_marca m
WHERE m.plantilla_id = p.plantilla_id
    AND p.plantilla_modificada_en IS DISTINCT FROM m.plantilla_modificada_en;

COMMIT;
