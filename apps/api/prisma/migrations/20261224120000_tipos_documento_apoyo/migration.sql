-- Administración decide qué documentos de apoyo se piden (`tipos_documento_apoyo`). Cada archivo pertenece a un tipo: uno por carrera o,
-- si el tipo es institucional, uno solo para todas (sin carrera). Solo se aceptan PDF, así que se quitan las columnas de la vista de los Word.
CREATE TABLE "tipos_documento_apoyo" (
  "tipo_documento_apoyo_id" uuid PRIMARY KEY,
  "nombre_tipo" varchar(120) NOT NULL,
  "indicacion_tipo" varchar(300),
  "tipo_obligatorio" boolean NOT NULL DEFAULT true,
  "tipo_institucional" boolean NOT NULL DEFAULT false,
  "creado_en" timestamptz(6) NOT NULL DEFAULT now(),
  "actualizado_en" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "tipos_documento_apoyo_nombre_tipo_check" CHECK (btrim("nombre_tipo") <> ''),
  CONSTRAINT "tipos_documento_apoyo_indicacion_tipo_check" CHECK (btrim("indicacion_tipo") <> '')
);

CREATE UNIQUE INDEX "tipos_documento_apoyo_nombre_tipo_unica" ON "tipos_documento_apoyo" (lower("nombre_tipo"));

CREATE TRIGGER "marcar_actualizado_en" BEFORE UPDATE ON "tipos_documento_apoyo" FOR EACH ROW EXECUTE FUNCTION "marcar_actualizado_en"();

INSERT INTO "tipos_documento_apoyo" ("tipo_documento_apoyo_id", "nombre_tipo", "indicacion_tipo", "tipo_institucional", "creado_en")
VALUES
  (gen_random_uuid(), 'Proyecto de carrera', 'El proyecto vigente, con los contenidos y las horas de cada materia y el perfil de egreso.', false, now() - interval '4 seconds'),
  (gen_random_uuid(), 'Habilidades blandas', 'La guía de habilidades blandas de la carrera.', false, now() - interval '3 seconds'),
  (gen_random_uuid(), 'TIC, TAC, IA y bibliografía', 'Las herramientas, la inteligencia artificial y los libros de cada materia.', false, now() - interval '2 seconds'),
  (gen_random_uuid(), 'Reglamento de evaluación', 'El reglamento vigente de evaluación estudiantil de la universidad.', true, now() - interval '1 second');

-- Un Word se queda con el PDF que ya se le había preparado; sin ese PDF no hay nada que mostrar y hay que decidir antes de seguir.
DO $$
DECLARE
  sin_pdf integer;
BEGIN
  SELECT count(*) INTO sin_pdf
  FROM "documentos_apoyo" documento
    INNER JOIN "archivos" archivo ON archivo."archivo_id" = documento."archivo_id"
  WHERE documento."archivo_vista_id" IS NULL AND archivo."tipo_archivo" <> 'application/pdf';
  IF sin_pdf > 0 THEN
    RAISE EXCEPTION 'Hay % documentos de apoyo que no están en PDF. Súbalos en PDF o elimínelos antes de aplicar esta migración.', sin_pdf;
  END IF;
END
$$;

CREATE TEMPORARY TABLE "originales_reemplazados" AS
SELECT "archivo_id" FROM "documentos_apoyo" WHERE "archivo_vista_id" IS NOT NULL AND "archivo_vista_id" <> "archivo_id";

UPDATE "documentos_apoyo"
SET "indice_archivo_id" = CASE WHEN "indice_archivo_id" = "archivo_id" THEN "archivo_vista_id" ELSE "indice_archivo_id" END,
    "archivo_id" = "archivo_vista_id"
WHERE "archivo_vista_id" IS NOT NULL AND "archivo_vista_id" <> "archivo_id";

DELETE FROM "archivos" WHERE "archivo_id" IN (SELECT "archivo_id" FROM "originales_reemplazados");

-- Los documentos que ya existen no se pierden: quedan en el tipo que lleva su nombre, o en uno nuevo que se crea con él.
ALTER TABLE "documentos_apoyo" ADD COLUMN "tipo_documento_apoyo_id" uuid;

CREATE TEMPORARY TABLE "nombres_documentos" AS
SELECT documento."documento_apoyo_id", documento."subido_en",
  documento.titulo || CASE WHEN documento.copia > 1 THEN ' (' || documento.copia || ')' ELSE '' END AS nombre
FROM (
  SELECT "documento_apoyo_id", "subido_en", titulo,
    row_number() OVER (PARTITION BY "carrera_id", lower(titulo) ORDER BY "subido_en", "documento_apoyo_id") AS copia
  FROM (
    SELECT base."documento_apoyo_id", base."carrera_id", base."subido_en",
      base.titulo || CASE WHEN EXISTS (SELECT 1 FROM "tipos_documento_apoyo" tipo WHERE tipo."tipo_institucional" AND lower(tipo."nombre_tipo") = lower(base.titulo)) THEN ' de la carrera' ELSE '' END AS titulo
    FROM (
      SELECT "documento_apoyo_id", "carrera_id", "subido_en",
        coalesce(nullif(btrim(left(regexp_replace(btrim("titulo_documento"), '\s*\(\d+\)$', ''), 100)), ''), btrim(left(btrim("titulo_documento"), 100))) AS titulo
      FROM "documentos_apoyo"
    ) base
  ) titulado
) documento;

INSERT INTO "tipos_documento_apoyo" ("tipo_documento_apoyo_id", "nombre_tipo", "tipo_obligatorio", "creado_en")
SELECT gen_random_uuid(), min(nombrado.nombre), false, now() + row_number() OVER (ORDER BY min(nombrado."subido_en"), lower(nombrado.nombre)) * interval '1 millisecond'
FROM "nombres_documentos" nombrado
WHERE NOT EXISTS (SELECT 1 FROM "tipos_documento_apoyo" tipo WHERE lower(tipo."nombre_tipo") = lower(nombrado.nombre))
GROUP BY lower(nombrado.nombre);

UPDATE "documentos_apoyo" documento
SET "tipo_documento_apoyo_id" = tipo."tipo_documento_apoyo_id"
FROM "nombres_documentos" nombrado
  INNER JOIN "tipos_documento_apoyo" tipo ON lower(tipo."nombre_tipo") = lower(nombrado.nombre)
WHERE nombrado."documento_apoyo_id" = documento."documento_apoyo_id";

DROP TABLE "originales_reemplazados", "nombres_documentos";

ALTER TABLE "documentos_apoyo"
  ALTER COLUMN "tipo_documento_apoyo_id" SET NOT NULL,
  ALTER COLUMN "carrera_id" DROP NOT NULL,
  ADD CONSTRAINT "documentos_apoyo_tipo_documento_apoyo_id_fk"
    FOREIGN KEY ("tipo_documento_apoyo_id") REFERENCES "tipos_documento_apoyo" ("tipo_documento_apoyo_id") ON DELETE RESTRICT,
  ADD CONSTRAINT "documentos_apoyo_tipo_documento_apoyo_id_carrera_id_unica"
    UNIQUE NULLS NOT DISTINCT ("tipo_documento_apoyo_id", "carrera_id"),
  DROP COLUMN "titulo_documento",
  DROP COLUMN "archivo_vista_id",
  DROP COLUMN "estado_vista";
