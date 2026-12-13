-- La aprobación de Coordinación guarda también la «Fecha de revisión»: revisiones_coordinacion repetía quién y cuándo de la aprobación. La tabla pasa a llamarse aprobaciones_silabo, como sus vecinas.
BEGIN;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "revisiones_coordinacion" revision
      LEFT JOIN "aprobaciones" aprobacion ON aprobacion."revision_silabo_id" = revision."revision_silabo_id"
    WHERE aprobacion."aprobacion_id" IS NULL OR aprobacion."aprobado_por" <> revision."revisado_por"
  ) THEN
    RAISE EXCEPTION 'Hay revisiones de Coordinación sin aprobación o hechas por otra persona: revíselas antes de migrar';
  END IF;
END $$;

ALTER TABLE "aprobaciones" RENAME TO "aprobaciones_silabo";
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.aprobaciones_silabo'::regclass AND conname = 'aprobaciones_id_not_null') THEN
    ALTER TABLE "aprobaciones_silabo" RENAME CONSTRAINT "aprobaciones_id_not_null" TO "aprobaciones_silabo_aprobacion_id_not_null";
  END IF;
END $$;

DO $$
DECLARE
  nombre text;
BEGIN
  FOR nombre IN SELECT conname FROM pg_constraint WHERE conrelid = 'public.aprobaciones_silabo'::regclass AND conname LIKE 'aprobaciones\_%' AND conname NOT LIKE 'aprobaciones\_silabo\_%' LOOP
    EXECUTE format('ALTER TABLE "aprobaciones_silabo" RENAME CONSTRAINT %I TO %I', nombre, 'aprobaciones_silabo_' || substr(nombre, 14));
  END LOOP;
  FOR nombre IN SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'aprobaciones_silabo' AND indexname LIKE 'aprobaciones\_%' AND indexname NOT LIKE 'aprobaciones\_silabo\_%' LOOP
    EXECUTE format('ALTER INDEX %I RENAME TO %I', nombre, 'aprobaciones_silabo_' || substr(nombre, 14));
  END LOOP;
END $$;

ALTER TABLE "aprobaciones_silabo" ADD COLUMN "fecha_revision" date;

ALTER TABLE "aprobaciones_silabo" DISABLE TRIGGER "proteger_aprobacion";
UPDATE "aprobaciones_silabo" aprobacion SET "fecha_revision" = revision."fecha_revision"
  FROM "revisiones_coordinacion" revision
  WHERE revision."revision_silabo_id" = aprobacion."revision_silabo_id";
ALTER TABLE "aprobaciones_silabo" ENABLE TRIGGER "proteger_aprobacion";

DROP TABLE "revisiones_coordinacion";

CREATE OR REPLACE FUNCTION "validar_relaciones_flujo"()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
    DECLARE
        silabo_relacionado uuid;
    BEGIN
        IF TG_TABLE_NAME = 'aprobaciones_silabo' THEN
            SELECT silabo_id INTO silabo_relacionado FROM revisiones_silabo WHERE revision_silabo_id = NEW.revision_silabo_id;
            IF EXISTS (
                SELECT 1 FROM aprobaciones_silabo a
                JOIN revisiones_silabo r ON r.revision_silabo_id = a.revision_silabo_id
                WHERE r.silabo_id = silabo_relacionado
                  AND a.clave_solicitud = NEW.clave_solicitud
                  AND a.aprobacion_id <> NEW.aprobacion_id
            ) THEN
                RAISE EXCEPTION 'La clave de solicitud de la aprobación ya se usó en el sílabo' USING ERRCODE = '23505';
            END IF;
        END IF;
        RETURN NEW;
    END;
    $function$;

COMMIT;
