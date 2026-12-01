BEGIN;

CREATE TEMP TABLE firma_biblioteca_marca_plantilla ON COMMIT DROP AS
SELECT plantilla_id, plantilla_modificada_en FROM plantilla_silabo;

UPDATE definiciones_campo d
  SET contenido_definicion_campo = '{"type": "doc", "content": [{"type": "paragraph", "attrs": {"textAlign": "left"}, "content": [{"type": "variable", "attrs": {"id": "firma_bibliotecario", "label": "firma_bibliotecario"}}]}]}'::jsonb
FROM campos_plantilla c
WHERE c.campo_plantilla_id = d.campo_plantilla_id AND c.clave_campo_plantilla = 'verificacion_bibliografia'
  AND c.vigente_en_plantilla AND d.vigente_en_plantilla
  AND jsonb_typeof(d.contenido_definicion_campo -> 'content') = 'array'
  AND jsonb_array_length(d.contenido_definicion_campo -> 'content') = 1
  AND d.contenido_definicion_campo #>> '{content,0,type}' = 'table'
  AND jsonb_path_exists(d.contenido_definicion_campo, '$.** ? (@.type == "variable" && @.attrs.id == "firma_bibliotecario")');

UPDATE plantilla_silabo p SET plantilla_modificada_en = m.plantilla_modificada_en
FROM firma_biblioteca_marca_plantilla m
WHERE m.plantilla_id = p.plantilla_id;

COMMIT;
