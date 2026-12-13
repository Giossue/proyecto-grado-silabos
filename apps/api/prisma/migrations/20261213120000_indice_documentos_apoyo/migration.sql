-- Índice de cada documento de apoyo, armado por la IA: capítulos y secciones con sus páginas y un resumen. Vale solo para el archivo con el que se armó (indice_archivo_id).
ALTER TABLE "documentos_apoyo"
  ADD COLUMN "indice_documento" jsonb,
  ADD COLUMN "indice_archivo_id" uuid,
  ADD CONSTRAINT "documentos_apoyo_indice_check" CHECK (
    ("indice_documento" IS NULL) = ("indice_archivo_id" IS NULL)
    AND ("indice_documento" IS NULL OR jsonb_typeof("indice_documento") = 'array')
  );
