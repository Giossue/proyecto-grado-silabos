DROP TABLE "fragmentos_documento_apoyo";

ALTER TABLE "documentos_apoyo" DROP CONSTRAINT "documentos_apoyo_indice_check";

UPDATE "documentos_apoyo" SET "indice_documento" = NULL, "indice_archivo_id" = NULL WHERE "indice_documento" IS NOT NULL;

ALTER TABLE "documentos_apoyo" ADD CONSTRAINT "documentos_apoyo_indice_check" CHECK (
  ("indice_documento" IS NULL) = ("indice_archivo_id" IS NULL)
  AND ("indice_documento" IS NULL OR jsonb_typeof("indice_documento") = 'object')
);
