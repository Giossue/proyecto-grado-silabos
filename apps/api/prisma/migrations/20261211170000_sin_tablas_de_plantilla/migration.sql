BEGIN;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM public.secciones_plantilla WHERE vigente_en_plantilla)
        AND EXISTS (SELECT 1 FROM public.plantilla_silabo WHERE jsonb_array_length(formulario_plantilla -> 'secciones') = 0) THEN
        RAISE EXCEPTION 'La plantilla todavía no tiene su formulario en plantilla_silabo.formulario_plantilla. Páselo antes de borrar las tablas.';
    END IF;
END;
$$;

DROP TABLE public.definiciones_campo;
DROP TABLE public.campos_plantilla;
DROP TABLE public.secciones_plantilla;
DROP FUNCTION public.marcar_cambio_plantilla();

COMMIT;
