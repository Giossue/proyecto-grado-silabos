-- Comentarios de Coordinación anclados a cada campo del sílabo: se guardan con la corrección y una sola vez.
ALTER TABLE public.revisiones_silabo ADD COLUMN correccion_comentarios jsonb;
ALTER TABLE public.revisiones_silabo ADD CONSTRAINT revisiones_silabo_correccion_comentarios_check CHECK (
    correccion_comentarios IS NULL OR (jsonb_typeof(correccion_comentarios) = 'array' AND correccion_justificacion IS NOT NULL)
);
DROP TRIGGER proteger_revision_silabo ON public.revisiones_silabo;
CREATE TRIGGER proteger_revision_silabo BEFORE DELETE OR UPDATE ON public.revisiones_silabo FOR EACH ROW EXECUTE FUNCTION public.proteger_registro_con_campos_unicos('correccion_justificacion', 'correccion_etapa', 'correccion_solicitada_por', 'correccion_solicitada_en', 'correccion_destino', 'correccion_comentarios');
