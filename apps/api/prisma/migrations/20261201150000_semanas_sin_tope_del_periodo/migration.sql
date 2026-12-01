BEGIN;

CREATE TEMP TABLE semanas_marca_plantilla ON COMMIT DROP AS
SELECT plantilla_id, plantilla_modificada_en FROM plantilla_silabo;

CREATE FUNCTION public.semanas_sin_periodo(nodo jsonb) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE AS $funcion$
BEGIN
  IF jsonb_typeof(nodo) = 'array' THEN
    RETURN COALESCE((SELECT jsonb_agg(public.semanas_sin_periodo(e.valor) ORDER BY e.orden) FROM jsonb_array_elements(nodo) WITH ORDINALITY AS e(valor, orden)), '[]'::jsonb);
  END IF;
  IF jsonb_typeof(nodo) IS DISTINCT FROM 'object' THEN
    RETURN nodo;
  END IF;
  IF nodo ->> 'type' = 'paragraph'
    AND jsonb_typeof(nodo -> 'content') = 'array'
    AND jsonb_array_length(nodo -> 'content') = 3
    AND nodo #>> '{content,0,type}' = 'text' AND nodo #>> '{content,0,text}' = 'Semanas ('
    AND nodo #>> '{content,1,type}' = 'variable' AND nodo #>> '{content,1,attrs,id}' = 'semanas_periodo'
    AND nodo #>> '{content,2,type}' = 'text' AND nodo #>> '{content,2,text}' = ')' THEN
    RETURN jsonb_set(nodo, '{content}', jsonb_build_array(jsonb_set(nodo #> '{content,0}', '{text}', '"Semanas"')));
  END IF;
  IF jsonb_typeof(nodo -> 'content') = 'array' THEN
    RETURN jsonb_set(nodo, '{content}', public.semanas_sin_periodo(nodo -> 'content'));
  END IF;
  RETURN nodo;
END
$funcion$;

UPDATE plantilla_silabo p SET definicion_plantilla = (
  SELECT json_object_agg(d.clave, CASE WHEN d.clave = 'blocks' THEN (
      SELECT json_object_agg(b.clave, CASE WHEN b.clave = 'unidades' THEN (
          SELECT json_object_agg(u.clave, CASE
              WHEN u.clave = 'rules' AND json_typeof(u.valor) = 'array' THEN (
                SELECT COALESCE(json_agg(r.valor ORDER BY r.orden), '[]'::json)
                FROM json_array_elements(u.valor) WITH ORDINALITY AS r(valor, orden)
                WHERE COALESCE(r.valor ->> 'code', r.valor #>> '{}') NOT IN ('semanas_maximas', 'semanas_unidades_incompletas'))
              WHEN u.clave = 'layout' THEN public.semanas_sin_periodo(u.valor::jsonb)::json
              ELSE u.valor END ORDER BY u.orden)
          FROM json_each(b.valor) WITH ORDINALITY AS u(clave, valor, orden))
        ELSE b.valor END ORDER BY b.orden)
      FROM json_each(d.valor) WITH ORDINALITY AS b(clave, valor, orden))
    ELSE d.valor END ORDER BY d.orden)
  FROM json_each(p.definicion_plantilla) WITH ORDINALITY AS d(clave, valor, orden))
WHERE json_typeof(p.definicion_plantilla) = 'object'
  AND json_typeof(p.definicion_plantilla -> 'blocks') = 'object'
  AND json_typeof(p.definicion_plantilla #> '{blocks,unidades}') = 'object';

UPDATE plantilla_silabo p SET plantilla_modificada_en = m.plantilla_modificada_en
FROM semanas_marca_plantilla m
WHERE m.plantilla_id = p.plantilla_id;

DROP FUNCTION public.semanas_sin_periodo(jsonb);

COMMIT;
