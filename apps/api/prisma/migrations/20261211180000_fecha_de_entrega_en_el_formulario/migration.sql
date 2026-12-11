BEGIN;

UPDATE public.plantilla_silabo
SET formulario_plantilla = jsonb_set(
    formulario_plantilla,
    '{secciones}',
    (formulario_plantilla -> 'secciones') || '[{"clave": "revision_aprobacion", "titulo": "12. Revisión y aprobación", "preguntas": [{"clave": "fecha_entrega", "nombre": "Fecha de entrega", "tipo": "fecha", "obligatoria": true, "ia_puede_leer": false}]}]'::jsonb
)
WHERE jsonb_array_length(formulario_plantilla -> 'secciones') > 0
    AND NOT jsonb_path_exists(formulario_plantilla, '$.secciones[*].preguntas[*] ? (@.clave == "fecha_entrega")');

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM public.silabos WHERE fecha_entrega IS NOT NULL)
        AND NOT EXISTS (SELECT 1 FROM public.plantilla_silabo WHERE jsonb_path_exists(formulario_plantilla, '$.secciones[*].preguntas[*] ? (@.clave == "fecha_entrega")')) THEN
        RAISE EXCEPTION 'La plantilla todavía no tiene su formulario en plantilla_silabo.formulario_plantilla. Páselo antes de mover las fechas de entrega.';
    END IF;
END;
$$;

UPDATE public.silabos
SET respuestas_silabo = jsonb_build_object('fecha_entrega', to_char(fecha_entrega, 'YYYY-MM-DD')) || respuestas_silabo
WHERE fecha_entrega IS NOT NULL;

UPDATE public.plantilla_silabo
SET definicion_plantilla = replace(definicion_plantilla::text, '"Fecha de entrega del sílabo"', '"Fecha de envío del sílabo"')::json;

ALTER TABLE public.silabos DROP COLUMN fecha_entrega;

COMMIT;
