-- Índice de cada documento de apoyo, armado por la IA: capítulos y secciones con sus páginas y un resumen. Vale solo para el archivo con el que se armó.
CREATE TABLE "indices_documento_apoyo" (
  "documento_apoyo_id" uuid PRIMARY KEY,
  "archivo_id" uuid NOT NULL,
  "secciones_indice" jsonb NOT NULL,
  "creado_en" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "indices_documento_apoyo_documento_apoyo_id_fk"
    FOREIGN KEY ("documento_apoyo_id") REFERENCES "documentos_apoyo" ("documento_apoyo_id") ON DELETE CASCADE,
  CONSTRAINT "indices_documento_apoyo_archivo_id_fk"
    FOREIGN KEY ("archivo_id") REFERENCES "archivos" ("archivo_id") ON DELETE CASCADE,
  CONSTRAINT "indices_documento_apoyo_secciones_check" CHECK (jsonb_typeof("secciones_indice") = 'array')
);

CREATE INDEX "indices_documento_apoyo_archivo_id_idx" ON "indices_documento_apoyo" ("archivo_id");
