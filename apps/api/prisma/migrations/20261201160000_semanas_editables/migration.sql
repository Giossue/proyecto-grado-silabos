BEGIN;

CREATE TEMP TABLE semanas_editables_marca ON COMMIT DROP AS
SELECT plantilla_id, plantilla_modificada_en FROM plantilla_silabo;

CREATE FUNCTION public.semanas_editables_cambiar(objeto json, ruta text[], nuevo json) RETURNS json
LANGUAGE plpgsql IMMUTABLE AS $funcion$
BEGIN
  IF cardinality(ruta) = 0 THEN
    RETURN nuevo;
  END IF;
  RETURN (
    SELECT json_object_agg(e.clave, CASE WHEN e.clave = ruta[1] THEN public.semanas_editables_cambiar(e.valor, ruta[2:], nuevo) ELSE e.valor END ORDER BY e.orden)
    FROM json_each(objeto) WITH ORDINALITY AS e(clave, valor, orden));
END
$funcion$;

CREATE FUNCTION public.semanas_editables_campos(campos json) RETURNS json
LANGUAGE sql IMMUTABLE AS $funcion$
  SELECT json_object_agg(c.clave, c.valor ORDER BY c.orden)
  FROM (
    SELECT e.clave, e.valor, e.orden * 2 AS orden FROM json_each(campos) WITH ORDINALITY AS e(clave, valor, orden)
    UNION ALL
    SELECT 'semana', '{"type": "number", "title": "Semanas", "multipleOf": 1, "maximum": 52, "numbered": true}'::json, e.orden * 2 + 1
    FROM json_each(campos) WITH ORDINALITY AS e(clave, valor, orden)
    WHERE e.clave = 'contenidos'
  ) AS c
$funcion$;

CREATE FUNCTION public.semanas_editables_diseno(nodo jsonb) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE AS $funcion$
BEGIN
  IF jsonb_typeof(nodo) = 'array' THEN
    RETURN COALESCE((SELECT jsonb_agg(public.semanas_editables_diseno(e.valor) ORDER BY e.orden) FROM jsonb_array_elements(nodo) WITH ORDINALITY AS e(valor, orden)), '[]'::jsonb);
  END IF;
  IF jsonb_typeof(nodo) IS DISTINCT FROM 'object' THEN
    RETURN nodo;
  END IF;
  IF nodo ->> 'type' = 'slot' AND nodo -> 'attrs' = '{"counter": "semana"}'::jsonb THEN
    RETURN jsonb_set(nodo, '{attrs}', '{"value": "semana"}'::jsonb);
  END IF;
  IF jsonb_typeof(nodo -> 'content') = 'array' THEN
    RETURN jsonb_set(nodo, '{content}', public.semanas_editables_diseno(nodo -> 'content'));
  END IF;
  RETURN nodo;
END
$funcion$;

CREATE FUNCTION public.semanas_editables_valor(nodo jsonb) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE AS $funcion$
DECLARE
  unidad jsonb;
  semana jsonb;
  unidades jsonb := '[]'::jsonb;
  semanas jsonb;
  contador integer := 0;
BEGIN
  IF jsonb_typeof(nodo) = 'array' THEN
    RETURN COALESCE((SELECT jsonb_agg(public.semanas_editables_valor(e.valor) ORDER BY e.orden) FROM jsonb_array_elements(nodo) WITH ORDINALITY AS e(valor, orden)), '[]'::jsonb);
  END IF;
  IF jsonb_typeof(nodo) IS DISTINCT FROM 'object' THEN
    RETURN nodo;
  END IF;
  IF nodo ->> 'type' = 'documentBlock' AND nodo #>> '{attrs,kind}' = 'unidades' THEN
    IF jsonb_typeof(nodo #> '{attrs,value,unidades}') IS DISTINCT FROM 'array' THEN
      RETURN nodo;
    END IF;
    FOR unidad IN SELECT e.valor FROM jsonb_array_elements(nodo #> '{attrs,value,unidades}') WITH ORDINALITY AS e(valor, orden) ORDER BY e.orden LOOP
      IF jsonb_typeof(unidad) = 'object' AND jsonb_typeof(unidad -> 'semanas') = 'array' THEN
        semanas := '[]'::jsonb;
        FOR semana IN SELECT e.valor FROM jsonb_array_elements(unidad -> 'semanas') WITH ORDINALITY AS e(valor, orden) ORDER BY e.orden LOOP
          contador := contador + 1;
          IF jsonb_typeof(semana) = 'object' AND NOT semana ? 'semana' THEN
            semana := semana || jsonb_build_object('semana', CASE WHEN contador <= 52 THEN contador::text ELSE '' END);
          END IF;
          semanas := semanas || jsonb_build_array(semana);
        END LOOP;
        unidad := jsonb_set(unidad, '{semanas}', semanas);
      END IF;
      unidades := unidades || jsonb_build_array(unidad);
    END LOOP;
    RETURN jsonb_set(nodo, '{attrs,value,unidades}', unidades);
  END IF;
  IF jsonb_typeof(nodo -> 'content') = 'array' THEN
    RETURN jsonb_set(nodo, '{content}', public.semanas_editables_valor(nodo -> 'content'));
  END IF;
  RETURN nodo;
END
$funcion$;

UPDATE plantilla_silabo p SET definicion_plantilla = public.semanas_editables_cambiar(
    public.semanas_editables_cambiar(
      p.definicion_plantilla,
      '{blocks,unidades,value,unidades,items,properties,semanas,items,properties}',
      public.semanas_editables_campos(p.definicion_plantilla #> '{blocks,unidades,value,unidades,items,properties,semanas,items,properties}')),
    '{blocks,unidades,layout}',
    public.semanas_editables_diseno((p.definicion_plantilla #> '{blocks,unidades,layout}')::jsonb)::json)
WHERE json_typeof(p.definicion_plantilla) = 'object'
  AND json_typeof(p.definicion_plantilla #> '{blocks,unidades,value,unidades,items,properties,semanas,items,properties}') = 'object'
  AND (p.definicion_plantilla #> '{blocks,unidades,value,unidades,items,properties,semanas,items,properties}') -> 'contenidos' IS NOT NULL
  AND (p.definicion_plantilla #> '{blocks,unidades,value,unidades,items,properties,semanas,items,properties}') -> 'semana' IS NULL
  AND json_typeof(p.definicion_plantilla #> '{blocks,unidades,layout}') = 'array'
  AND jsonb_path_exists((p.definicion_plantilla #> '{blocks,unidades,layout}')::jsonb, 'strict $.** ? (@.type == "slot" && @.attrs.counter == "semana")');

UPDATE valores_campo v SET valor_campo = public.semanas_editables_valor(v.valor_campo)
FROM definiciones_campo d
INNER JOIN campos_plantilla c ON c.campo_plantilla_id = d.campo_plantilla_id
WHERE d.definicion_campo_id = v.definicion_campo_id
  AND c.clave_campo_plantilla = 'unidades'
  AND c.vigente_en_plantilla
  AND d.vigente_en_plantilla
  AND v.valor_campo IS DISTINCT FROM public.semanas_editables_valor(v.valor_campo);

UPDATE plantilla_silabo p SET plantilla_modificada_en = m.plantilla_modificada_en
FROM semanas_editables_marca m
WHERE m.plantilla_id = p.plantilla_id
  AND p.plantilla_modificada_en IS DISTINCT FROM m.plantilla_modificada_en;

DROP FUNCTION public.semanas_editables_valor(jsonb);
DROP FUNCTION public.semanas_editables_diseno(jsonb);
DROP FUNCTION public.semanas_editables_campos(json);
DROP FUNCTION public.semanas_editables_cambiar(json, text[], json);

COMMIT;
