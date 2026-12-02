-- Pasa al banco de la carrera las opciones que Coordinación dejaba por materia («Elegir una / Elegir varias»).
-- Una entrada por carrera y campo, con las opciones sin repetir y en el orden en que aparecían; las filas por materia quedan como estaban.
WITH sueltas AS (
  SELECT a.carrera_id,
         cp.clave_campo_plantilla AS clave,
         btrim(o.texto) AS texto,
         min(lpad(coalesce(a.ciclo_asignatura, 0)::text, 3, '0') || a.codigo_asignatura || lpad(o.n::text, 4, '0')) AS orden
  FROM valores_campo v
  JOIN asignaturas a ON a.asignatura_id = v.asignatura_id
  JOIN definiciones_campo d ON d.definicion_campo_id = v.definicion_campo_id
  JOIN campos_plantilla cp ON cp.campo_plantilla_id = d.campo_plantilla_id
  CROSS JOIN LATERAL jsonb_array_elements_text(v.valor_campo -> 'attrs' -> 'teacherOptions' -> 'options') WITH ORDINALITY AS o(texto, n)
  WHERE v.asignatura_id IS NOT NULL
    AND v.silabo_id IS NULL
    AND jsonb_typeof(v.valor_campo -> 'attrs' -> 'teacherOptions' -> 'options') = 'array'
    AND btrim(o.texto) <> ''
  GROUP BY 1, 2, 3
),
grupos AS (
  SELECT carrera_id, clave, jsonb_agg(texto ORDER BY orden) AS textos
  FROM sueltas
  GROUP BY 1, 2
)
INSERT INTO opciones_banco_carrera (opcion_banco_id, carrera_id, textos_opcion, destinos_opcion, posicion_opcion)
SELECT uuidv7(),
       g.carrera_id,
       g.textos,
       jsonb_build_array(g.clave),
       coalesce((SELECT max(b.posicion_opcion) + 1 FROM opciones_banco_carrera b WHERE b.carrera_id = g.carrera_id), 0)
         + row_number() OVER (PARTITION BY g.carrera_id ORDER BY g.clave) - 1
FROM grupos g;
