BEGIN;

DROP TRIGGER marcar_formulario_o_documento_modificado ON public.plantilla_silabo;

ALTER TABLE public.plantilla_silabo
    DROP CONSTRAINT plantilla_silabo_documento_plantilla_check,
    DROP COLUMN documento_plantilla,
    ADD COLUMN documento_archivo_id uuid NULL,
    ADD CONSTRAINT plantilla_silabo_documento_archivo_id_fk FOREIGN KEY (documento_archivo_id) REFERENCES public.archivos (archivo_id) ON DELETE RESTRICT;

CREATE OR REPLACE FUNCTION public.marcar_formulario_o_documento_modificado() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF OLD.documento_archivo_id IS DISTINCT FROM NEW.documento_archivo_id
        OR public.formulario_sin_lectura_ia(OLD.formulario_plantilla) IS DISTINCT FROM public.formulario_sin_lectura_ia(NEW.formulario_plantilla) THEN
        NEW.plantilla_modificada_en := clock_timestamp();
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER marcar_formulario_o_documento_modificado
    BEFORE UPDATE OF formulario_plantilla, documento_archivo_id ON public.plantilla_silabo
    FOR EACH ROW EXECUTE FUNCTION public.marcar_formulario_o_documento_modificado();

CREATE OR REPLACE FUNCTION public.proteger_archivo_registrado() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF TG_OP = 'DELETE' AND OLD.categoria IN ('documento_apoyo', 'documento_apoyo_vista', 'documento_plantilla') THEN
        RETURN OLD;
    END IF;
    IF reinicio_institucional_habilitado() THEN
        RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
    END IF;
    RAISE EXCEPTION 'El registro histórico es inmutable' USING ERRCODE = '23514';
END;
$$;

COMMIT;
