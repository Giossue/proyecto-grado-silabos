-- Un logo de facultad reemplazado o renombrado se borra, como el documento de la plantilla: así queda un solo archivo por facultad. Los sílabos no apuntan al registro del logo. Los demás archivos siguen sin poder cambiarse ni borrarse.
BEGIN;

CREATE OR REPLACE FUNCTION public.proteger_archivo_registrado() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF TG_OP = 'DELETE' AND OLD.categoria IN ('documento_apoyo', 'documento_apoyo_vista', 'documento_plantilla', 'logo_facultad') THEN
        RETURN OLD;
    END IF;
    IF reinicio_institucional_habilitado() THEN
        RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
    END IF;
    RAISE EXCEPTION 'El registro histórico es inmutable' USING ERRCODE = '23514';
END;
$$;

COMMIT;
