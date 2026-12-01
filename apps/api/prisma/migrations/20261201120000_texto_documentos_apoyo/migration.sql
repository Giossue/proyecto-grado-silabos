CREATE TABLE "fragmentos_documento_apoyo" (
  "fragmento_documento_apoyo_id" uuid PRIMARY KEY,
  "documento_apoyo_id" uuid NOT NULL,
  "archivo_id" uuid NOT NULL,
  "pagina_fragmento" smallint NOT NULL,
  "posicion_fragmento" smallint NOT NULL,
  "texto_fragmento" text NOT NULL,
  "busqueda_fragmento" tsvector GENERATED ALWAYS AS (to_tsvector('spanish', translate(lower("texto_fragmento"), 'áéíóúüñ', 'aeiouun'))) STORED,
  "creado_en" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "fragmentos_documento_apoyo_documento_apoyo_id_fk"
    FOREIGN KEY ("documento_apoyo_id") REFERENCES "documentos_apoyo" ("documento_apoyo_id") ON DELETE CASCADE,
  CONSTRAINT "fragmentos_documento_apoyo_archivo_id_fk"
    FOREIGN KEY ("archivo_id") REFERENCES "archivos" ("archivo_id") ON DELETE CASCADE,
  CONSTRAINT "fragmentos_documento_apoyo_posicion_unica" UNIQUE ("documento_apoyo_id", "posicion_fragmento"),
  CONSTRAINT "fragmentos_documento_apoyo_pagina_check" CHECK ("pagina_fragmento" > 0),
  CONSTRAINT "fragmentos_documento_apoyo_texto_check" CHECK (length("texto_fragmento") > 0)
);

CREATE INDEX "fragmentos_documento_apoyo_archivo_id_idx" ON "fragmentos_documento_apoyo" ("archivo_id");
CREATE INDEX "fragmentos_documento_apoyo_busqueda_idx" ON "fragmentos_documento_apoyo" USING gin ("busqueda_fragmento");
