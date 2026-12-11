BEGIN;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM public.valores_campo v
        JOIN public.silabos s ON s.silabo_id = v.silabo_id
        WHERE s.respuestas_silabo = '{}'::jsonb
    ) THEN
        RAISE EXCEPTION 'Hay respuestas en valores_campo que no están en silabos.respuestas_silabo. Páselas antes de borrar la tabla.';
    END IF;
END;
$$;

DROP TABLE public.valores_campo;

COMMIT;
