BEGIN;

ALTER TABLE public.plantilla_silabo
    ADD COLUMN formulario_plantilla jsonb NOT NULL DEFAULT '{"secciones": []}'::jsonb,
    ADD COLUMN documento_plantilla jsonb NOT NULL DEFAULT '{"type": "doc", "content": [{"type": "paragraph"}]}'::jsonb,
    ADD CONSTRAINT plantilla_silabo_formulario_plantilla_check CHECK (jsonb_typeof(formulario_plantilla -> 'secciones') IS NOT DISTINCT FROM 'array'),
    ADD CONSTRAINT plantilla_silabo_documento_plantilla_check CHECK (documento_plantilla ->> 'type' IS NOT DISTINCT FROM 'doc' AND jsonb_typeof(documento_plantilla -> 'content') IS NOT DISTINCT FROM 'array');

ALTER TABLE public.silabos
    ADD COLUMN respuestas_silabo jsonb NOT NULL DEFAULT '{}'::jsonb,
    ADD CONSTRAINT silabos_respuestas_silabo_check CHECK (jsonb_typeof(respuestas_silabo) IS NOT DISTINCT FROM 'object');

CREATE FUNCTION public.formulario_sin_lectura_ia(formulario jsonb) RETURNS jsonb
    LANGUAGE sql IMMUTABLE
    AS $$
    SELECT jsonb_set(
        formulario,
        '{secciones}',
        COALESCE((
            SELECT jsonb_agg(
                CASE WHEN jsonb_typeof(seccion -> 'preguntas') = 'array' THEN jsonb_set(
                    seccion,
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

CREATE FUNCTION public.marcar_formulario_o_documento_modificado() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF OLD.documento_plantilla IS DISTINCT FROM NEW.documento_plantilla
        OR public.formulario_sin_lectura_ia(OLD.formulario_plantilla) IS DISTINCT FROM public.formulario_sin_lectura_ia(NEW.formulario_plantilla) THEN
        NEW.plantilla_modificada_en := clock_timestamp();
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER marcar_formulario_o_documento_modificado
    BEFORE UPDATE OF formulario_plantilla, documento_plantilla ON public.plantilla_silabo
    FOR EACH ROW EXECUTE FUNCTION public.marcar_formulario_o_documento_modificado();

COMMIT;
