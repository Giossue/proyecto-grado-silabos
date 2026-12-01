BEGIN;

CREATE TEMP TABLE punto9_marca_plantilla ON COMMIT DROP AS
SELECT plantilla_id, plantilla_modificada_en FROM plantilla_silabo;

CREATE FUNCTION public.punto9_texto(nodo jsonb) RETURNS text LANGUAGE plpgsql IMMUTABLE AS $fn$
BEGIN
  IF nodo ->> 'type' = 'text' THEN RETURN coalesce(nodo ->> 'text', ''); END IF;
  IF nodo ->> 'type' = 'hardBreak' THEN RETURN E'\n'; END IF;
  IF coalesce(jsonb_typeof(nodo -> 'content'), '') <> 'array' THEN RETURN ''; END IF;
  RETURN coalesce((
    SELECT string_agg(public.punto9_texto(hijo), CASE WHEN nodo ->> 'type' IN ('tableCell', 'tableHeader', 'bulletList', 'orderedList', 'listItem') THEN E'\n' ELSE '' END ORDER BY orden)
    FROM jsonb_array_elements(nodo -> 'content') WITH ORDINALITY AS x(hijo, orden)
  ), '');
END
$fn$;

CREATE FUNCTION public.punto9_bloque(valor jsonb, origen text) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE AS $fn$
DECLARE
  tablas jsonb;
  fila jsonb;
  celdas jsonb;
  encabezados integer := 0;
  filas jsonb := '[]'::jsonb;
  textos text[];
  marcas integer[];
  niveles constant text[] := ARRAY['alta', 'media', 'baja'];
BEGIN
  IF jsonb_typeof(valor) IS DISTINCT FROM 'object' OR valor ->> 'type' IS DISTINCT FROM 'doc' OR jsonb_typeof(valor -> 'content') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Punto 9 (%): no es un documento.', origen;
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(valor -> 'content') AS n(nodo) WHERE nodo ->> 'type' = 'documentBlock' AND nodo #>> '{attrs,kind}' = 'contribucion_perfil') THEN
    RETURN valor;
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(valor -> 'content') AS n(nodo)
      WHERE nodo ->> 'type' <> 'table' AND NOT (nodo ->> 'type' = 'paragraph' AND btrim(public.punto9_texto(nodo), E' \n\t') = '')) THEN
    RAISE EXCEPTION 'Punto 9 (%): tiene texto fuera de la tabla.', origen;
  END IF;
  SELECT coalesce(jsonb_agg(nodo), '[]'::jsonb) INTO tablas FROM jsonb_array_elements(valor -> 'content') AS n(nodo) WHERE nodo ->> 'type' = 'table';
  IF jsonb_array_length(tablas) <> 1 THEN
    RAISE EXCEPTION 'Punto 9 (%): se esperaba una sola tabla y hay %.', origen, jsonb_array_length(tablas);
  END IF;
  FOR fila IN SELECT r FROM jsonb_array_elements(tablas -> 0 -> 'content') WITH ORDINALITY AS x(r, orden) ORDER BY orden LOOP
    celdas := coalesce(fila -> 'content', '[]'::jsonb);
    IF jsonb_array_length(celdas) > 0 AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(celdas) AS c(celda) WHERE celda ->> 'type' <> 'tableHeader') THEN
      IF jsonb_array_length(filas) > 0 THEN RAISE EXCEPTION 'Punto 9 (%): hay un encabezado entre las filas.', origen; END IF;
      encabezados := encabezados + 1;
      IF encabezados = 2 AND NOT (
        jsonb_array_length(celdas) = 3
        AND btrim(public.punto9_texto(celdas -> 0)) ~* '^alta\M'
        AND btrim(public.punto9_texto(celdas -> 1)) ~* '^media\M'
        AND btrim(public.punto9_texto(celdas -> 2)) ~* '^baja\M') THEN
        RAISE EXCEPTION 'Punto 9 (%): el encabezado no tiene ALTA, MEDIA y BAJA.', origen;
      END IF;
      CONTINUE;
    END IF;
    IF jsonb_array_length(celdas) <> 5 OR EXISTS (SELECT 1 FROM jsonb_array_elements(celdas) AS c(celda)
        WHERE celda ->> 'type' <> 'tableCell' OR coalesce((celda #>> '{attrs,colspan}')::int, 1) <> 1 OR coalesce((celda #>> '{attrs,rowspan}')::int, 1) <> 1) THEN
      RAISE EXCEPTION 'Punto 9 (%): una fila no tiene las cinco celdas de la tabla.', origen;
    END IF;
    textos := ARRAY(SELECT public.punto9_texto(celda) FROM jsonb_array_elements(celdas) WITH ORDINALITY AS c(celda, orden) ORDER BY orden);
    IF length(textos[1]) > 1000 OR length(textos[5]) > 1000 THEN
      RAISE EXCEPTION 'Punto 9 (%): una celda supera los 1000 caracteres.', origen;
    END IF;
    IF EXISTS (SELECT 1 FROM unnest(textos[2:4]) AS t(texto) WHERE btrim(texto, E' \n\t') <> '' AND texto !~ '^\s*[xX✓]\s*$') THEN
      RAISE EXCEPTION 'Punto 9 (%): una celda del nivel tiene otro texto que una marca.', origen;
    END IF;
    marcas := ARRAY(SELECT posicion FROM unnest(textos[2:4]) WITH ORDINALITY AS t(texto, posicion) WHERE texto ~ '^\s*[xX✓]\s*$');
    filas := filas || jsonb_build_array(jsonb_build_object(
      'resultado', textos[1],
      'nivel', CASE WHEN cardinality(marcas) = 1 THEN niveles[marcas[1]] END,
      'perfil', textos[5]));
  END LOOP;
  IF encabezados <> 2 OR jsonb_array_length(filas) = 0 OR jsonb_array_length(filas) > 100 THEN
    RAISE EXCEPTION 'Punto 9 (%): la tabla no tiene la forma esperada.', origen;
  END IF;
  RETURN jsonb_build_object('type', 'doc', 'content', jsonb_build_array(jsonb_build_object('type', 'documentBlock', 'attrs',
      jsonb_build_object('kind', 'contribucion_perfil', 'props', '[]'::jsonb, 'value', jsonb_build_object('filas', filas)))))
    || CASE WHEN valor ? 'attrs' THEN jsonb_build_object('attrs', valor -> 'attrs') ELSE '{}'::jsonb END;
END
$fn$;

DO $migracion$
DECLARE
  definicion record;
  plantilla json;
  convertido jsonb;
  filas_iniciales integer;
  contenido constant jsonb := '{"type": "doc", "content": [{"type": "documentBlock", "attrs": {"kind": "contribucion_perfil", "props": [], "value": []}}]}';
  huella constant char(64) := '6eea751465c1920bcc88548e2236ef101ad7780435d761477a057c807114f4ac';
  bloque constant text := '{"label":"Relación con el perfil de egreso","props":{},"rules":[],"value":{"filas":{"type":"array","title":"resultado","minItems":__MIN__,"maxItems":100,"initial":__MIN__,"items":{"type":"object","properties":{"resultado":{"type":"string","title":"Resultados de aprendizaje de la asignatura","maxLength":1000,"multiline":true},"nivel":{"type":"string","title":"Nivel de contribución","oneOf":[{"const":"alta","title":"ALTA (A)"},{"const":"media","title":"MEDIA (M)"},{"const":"baja","title":"BAJA (B)"}]},"perfil":{"type":"string","title":"Resultados de aprendizaje que aportan al perfil de egreso de la carrera","maxLength":1000,"multiline":true}}}}},"layout":[{"type":"table","content":[{"type":"tableRow","content":[{"type":"tableHeader","attrs":{"colspan":1,"rowspan":2,"colwidth":null,"backgroundColor":null,"textColor":null,"textAlign":null,"bold":null,"italic":null,"borderStyle":null},"content":[{"type":"paragraph","attrs":{"textAlign":"left"},"content":[{"type":"text","text":"Resultados de aprendizaje de la asignatura"}]}]},{"type":"tableHeader","attrs":{"colspan":3,"rowspan":1,"colwidth":null,"backgroundColor":null,"textColor":null,"textAlign":null,"bold":null,"italic":null,"borderStyle":null},"content":[{"type":"paragraph","attrs":{"textAlign":"left"},"content":[{"type":"text","text":"Nivel de contribución (resultados de aprendizaje del perfil de egreso de la carrera)"}]}]},{"type":"tableHeader","attrs":{"colspan":1,"rowspan":2,"colwidth":null,"backgroundColor":null,"textColor":null,"textAlign":null,"bold":null,"italic":null,"borderStyle":null},"content":[{"type":"paragraph","attrs":{"textAlign":"left"},"content":[{"type":"text","text":"Resultados de aprendizaje que aportan al perfil de egreso de la carrera"}]}]}]},{"type":"tableRow","content":[{"type":"tableHeader","attrs":{"colspan":1,"rowspan":1,"colwidth":null,"backgroundColor":null,"textColor":null,"textAlign":null,"bold":null,"italic":null,"borderStyle":null},"content":[{"type":"paragraph","attrs":{"textAlign":"left"},"content":[{"type":"text","text":"ALTA (A)"}]}]},{"type":"tableHeader","attrs":{"colspan":1,"rowspan":1,"colwidth":null,"backgroundColor":null,"textColor":null,"textAlign":null,"bold":null,"italic":null,"borderStyle":null},"content":[{"type":"paragraph","attrs":{"textAlign":"left"},"content":[{"type":"text","text":"MEDIA (M)"}]}]},{"type":"tableHeader","attrs":{"colspan":1,"rowspan":1,"colwidth":null,"backgroundColor":null,"textColor":null,"textAlign":null,"bold":null,"italic":null,"borderStyle":null},"content":[{"type":"paragraph","attrs":{"textAlign":"left"},"content":[{"type":"text","text":"BAJA (B)"}]}]}]},{"type":"tableRow","attrs":{"repeat":{"value":"filas"}},"content":[{"type":"tableCell","attrs":{"colspan":1,"rowspan":1,"colwidth":null,"backgroundColor":null,"textColor":null,"textAlign":null,"bold":null,"italic":null,"borderStyle":null},"content":[{"type":"paragraph","attrs":{"textAlign":"left"},"content":[{"type":"slot","attrs":{"value":"resultado"}}]}]},{"type":"tableCell","attrs":{"colspan":1,"rowspan":1,"colwidth":null,"backgroundColor":null,"textColor":null,"textAlign":null,"bold":null,"italic":null,"borderStyle":null},"content":[{"type":"paragraph","attrs":{"textAlign":"left"},"content":[{"type":"slot","attrs":{"value":"nivel","option":"alta"}}]}]},{"type":"tableCell","attrs":{"colspan":1,"rowspan":1,"colwidth":null,"backgroundColor":null,"textColor":null,"textAlign":null,"bold":null,"italic":null,"borderStyle":null},"content":[{"type":"paragraph","attrs":{"textAlign":"left"},"content":[{"type":"slot","attrs":{"value":"nivel","option":"media"}}]}]},{"type":"tableCell","attrs":{"colspan":1,"rowspan":1,"colwidth":null,"backgroundColor":null,"textColor":null,"textAlign":null,"bold":null,"italic":null,"borderStyle":null},"content":[{"type":"paragraph","attrs":{"textAlign":"left"},"content":[{"type":"slot","attrs":{"value":"nivel","option":"baja"}}]}]},{"type":"tableCell","attrs":{"colspan":1,"rowspan":1,"colwidth":null,"backgroundColor":null,"textColor":null,"textAlign":null,"bold":null,"italic":null,"borderStyle":null},"content":[{"type":"paragraph","attrs":{"textAlign":"left"},"content":[{"type":"slot","attrs":{"value":"perfil"}}]}]}]}]}]}';
BEGIN
  FOR definicion IN
    SELECT d.definicion_campo_id, d.plantilla_id, d.contenido_definicion_campo AS contenido FROM definiciones_campo d
      INNER JOIN campos_plantilla c ON c.campo_plantilla_id = d.campo_plantilla_id
    WHERE c.clave_campo_plantilla = 'contribucion_perfil' AND c.vigente_en_plantilla AND d.vigente_en_plantilla
  LOOP
    IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(definicion.contenido -> 'content') AS n(nodo) WHERE nodo ->> 'type' = 'documentBlock') THEN
      convertido := public.punto9_bloque(definicion.contenido, 'plantilla ' || definicion.definicion_campo_id);
      IF EXISTS (SELECT 1 FROM jsonb_array_elements(convertido #> '{content,0,attrs,value,filas}') AS f(fila)
          WHERE fila ->> 'resultado' <> '' OR fila ->> 'perfil' <> '' OR fila ->> 'nivel' IS NOT NULL) THEN
        RAISE EXCEPTION 'Punto 9: la tabla de la plantilla trae texto en sus filas.';
      END IF;
      filas_iniciales := jsonb_array_length(convertido #> '{content,0,attrs,value,filas}');

      SELECT p.definicion_plantilla INTO plantilla FROM plantilla_silabo p WHERE p.plantilla_id = definicion.plantilla_id FOR UPDATE;
      IF plantilla::jsonb <> '{}'::jsonb THEN
        IF json_typeof(plantilla -> 'blocks') IS DISTINCT FROM 'object' THEN
          RAISE EXCEPTION 'Punto 9: la plantilla % no tiene bloques.', definicion.plantilla_id;
        END IF;
        IF (plantilla -> 'blocks')::jsonb ? 'contribucion_perfil' THEN
          RAISE EXCEPTION 'Punto 9: la plantilla % ya tiene otra tabla «contribucion_perfil».', definicion.plantilla_id;
        END IF;
        UPDATE plantilla_silabo p SET definicion_plantilla = (
          SELECT json_object_agg(d.key, CASE WHEN d.key = 'blocks' THEN (
              SELECT json_object_agg(b.key, b.value ORDER BY b.orden) FROM (
                SELECT e.key, e.value, e.orden FROM json_each(d.value) WITH ORDINALITY AS e(key, value, orden)
                UNION ALL
                SELECT 'contribucion_perfil', replace(bloque, '__MIN__', filas_iniciales::text)::json, 2147483647
              ) AS b)
            ELSE d.value END ORDER BY d.orden)
          FROM json_each(p.definicion_plantilla) WITH ORDINALITY AS d(key, value, orden))
        WHERE p.plantilla_id = definicion.plantilla_id;
      END IF;

      UPDATE definiciones_campo SET contenido_definicion_campo = contenido WHERE definicion_campo_id = definicion.definicion_campo_id;
    END IF;

    UPDATE valores_campo v
      SET valor_campo = public.punto9_bloque(v.valor_campo, 'valor ' || v.valor_campo_id),
          huella_definicion_campo = CASE WHEN v.huella_definicion_campo IS NULL THEN NULL ELSE huella END
    WHERE v.definicion_campo_id = definicion.definicion_campo_id
      AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(v.valor_campo -> 'content') = 'array' THEN v.valor_campo -> 'content' ELSE '[]'::jsonb END) AS n(nodo)
        WHERE nodo ->> 'type' = 'documentBlock' AND nodo #>> '{attrs,kind}' = 'contribucion_perfil');
  END LOOP;

  UPDATE definiciones_campo d
    SET contenido_definicion_campo = '{"type": "doc", "content": [{"type": "paragraph", "attrs": {"textAlign": "left"}, "content": [{"type": "text", "text": "Ninguno"}]}]}'::jsonb
  FROM campos_plantilla c
  WHERE c.campo_plantilla_id = d.campo_plantilla_id AND c.clave_campo_plantilla = 'correquisitos_asignatura'
    AND c.vigente_en_plantilla AND d.vigente_en_plantilla
    AND jsonb_typeof(d.contenido_definicion_campo -> 'content') = 'array'
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(d.contenido_definicion_campo -> 'content') AS n(nodo) WHERE nodo ->> 'type' <> 'paragraph' OR nodo ? 'content');
END
$migracion$;

UPDATE plantilla_silabo p SET plantilla_modificada_en = m.plantilla_modificada_en
FROM punto9_marca_plantilla m
WHERE m.plantilla_id = p.plantilla_id;

DROP FUNCTION public.punto9_bloque(jsonb, text);
DROP FUNCTION public.punto9_texto(jsonb);

COMMIT;
