-- El destino de la corrección se guarda junto con los demás datos de la corrección: el trigger debe dejarlo cambiar una vez.
DROP TRIGGER proteger_revision_silabo ON public.revisiones_silabo;
CREATE TRIGGER proteger_revision_silabo BEFORE DELETE OR UPDATE ON public.revisiones_silabo FOR EACH ROW EXECUTE FUNCTION public.proteger_registro_con_campos_unicos('correccion_justificacion', 'correccion_etapa', 'correccion_solicitada_por', 'correccion_solicitada_en', 'correccion_destino');
