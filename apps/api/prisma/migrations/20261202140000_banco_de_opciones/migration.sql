-- Banco de opciones de la carrera: cada fila tiene varias opciones de Coordinación y los campos (o columnas de tabla) donde las ve el docente.
CREATE TABLE "opciones_banco_carrera" (
  "opcion_banco_id" uuid PRIMARY KEY,
  "carrera_id" uuid NOT NULL,
  "textos_opcion" jsonb NOT NULL,
  "destinos_opcion" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "posicion_opcion" integer NOT NULL DEFAULT 0,
  "creado_en" timestamptz(6) NOT NULL DEFAULT now(),
  "actualizado_en" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "opciones_banco_carrera_carrera_id_fk"
    FOREIGN KEY ("carrera_id") REFERENCES "carreras" ("carrera_id") ON DELETE CASCADE,
  CONSTRAINT "opciones_banco_carrera_textos_check" CHECK (jsonb_typeof("textos_opcion") = 'array'),
  CONSTRAINT "opciones_banco_carrera_destinos_check" CHECK (jsonb_typeof("destinos_opcion") = 'array')
);

CREATE INDEX "opciones_banco_carrera_carrera_id_idx" ON "opciones_banco_carrera" ("carrera_id");

CREATE TRIGGER "marcar_actualizado_en" BEFORE UPDATE ON "opciones_banco_carrera" FOR EACH ROW EXECUTE FUNCTION "marcar_actualizado_en"();
