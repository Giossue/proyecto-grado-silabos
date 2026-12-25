BEGIN;

-- El formulario con que se responde en cada proceso: dice qué cambió cuando Administración modifica la plantilla.
ALTER TABLE "convocatorias_universidad" ADD COLUMN "formulario_proceso" jsonb;

-- Con el proceso en curso la plantilla no se puede cambiar, así que es la vigente. En los demás, la del último envío o la que
-- guardó un sílabo sin enviar al finalizar; si no hay ninguna, la vigente.
UPDATE "convocatorias_universidad" proceso SET "formulario_proceso" = coalesce(
  CASE WHEN proceso."estado_convocatoria_universidad" <> 'en_curso' THEN coalesce(
    (SELECT revision."contenido_enviado" -> 'form' FROM "revisiones_silabo" revision
        INNER JOIN "silabos" silabo ON silabo."silabo_id" = revision."silabo_id"
        INNER JOIN "convocatorias_carreras" convocatoria ON convocatoria."convocatoria_carrera_id" = silabo."convocatoria_carrera_id"
      WHERE convocatoria."convocatoria_universidad_id" = proceso."convocatoria_universidad_id" AND jsonb_typeof(revision."contenido_enviado" -> 'form') = 'object'
      ORDER BY revision."enviado_en" DESC LIMIT 1),
    (SELECT silabo."datos_academicos_silabo" #> '{closed_document,form}' FROM "silabos" silabo
        INNER JOIN "convocatorias_carreras" convocatoria ON convocatoria."convocatoria_carrera_id" = silabo."convocatoria_carrera_id"
      WHERE convocatoria."convocatoria_universidad_id" = proceso."convocatoria_universidad_id" AND jsonb_typeof(silabo."datos_academicos_silabo" #> '{closed_document,form}') = 'object'
      LIMIT 1)
  ) END,
  (SELECT plantilla."formulario_plantilla" FROM "plantilla_silabo" plantilla LIMIT 1)
);

-- Lo que el docente tenía escrito antes de que algo lo reemplazara o lo borrara, y mientras avanza. Los envíos ya están en revisiones_silabo.
CREATE TABLE "versiones_silabo" (
  "version_silabo_id" uuid PRIMARY KEY,
  "silabo_id" uuid,
  "paralelo_id" uuid NOT NULL,
  "convocatoria_carrera_id" uuid NOT NULL,
  "usuario_id" uuid NOT NULL,
  "respuestas" jsonb NOT NULL,
  "formulario" jsonb,
  "motivo" varchar(20) NOT NULL,
  "creado_en" timestamptz(0) NOT NULL DEFAULT now(),
  CONSTRAINT "versiones_silabo_motivo_check" CHECK ("motivo" IN ('avance', 'respuesta_borrada', 'copia_paralelo', 'recuperacion', 'cambio_plantilla', 'cambio_docente')),
  CONSTRAINT "versiones_silabo_respuestas_check" CHECK (jsonb_typeof("respuestas") = 'object'),
  CONSTRAINT "versiones_silabo_silabo_id_fk" FOREIGN KEY ("silabo_id") REFERENCES "silabos" ("silabo_id") ON DELETE SET NULL,
  CONSTRAINT "versiones_silabo_paralelo_id_fk" FOREIGN KEY ("paralelo_id") REFERENCES "paralelos" ("paralelo_id") ON DELETE RESTRICT,
  CONSTRAINT "versiones_silabo_convocatoria_carrera_id_fk" FOREIGN KEY ("convocatoria_carrera_id") REFERENCES "convocatorias_carreras" ("convocatoria_carrera_id") ON DELETE RESTRICT,
  CONSTRAINT "versiones_silabo_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "usuarios" ("usuario_id") ON DELETE RESTRICT
);

COMMENT ON COLUMN "versiones_silabo"."silabo_id" IS 'Vacío si el sílabo se eliminó porque el paralelo pasó a otro docente.';
COMMENT ON COLUMN "versiones_silabo"."formulario" IS 'El formulario con que se respondió, solo si ya no es el del proceso.';
COMMENT ON COLUMN "versiones_silabo"."creado_en" IS 'Cuándo se guardó la copia; en los avances, cuándo quedaron así las respuestas.';

CREATE INDEX "versiones_silabo_silabo_id_creado_en_idx" ON "versiones_silabo" ("silabo_id", "creado_en");
CREATE INDEX "versiones_silabo_usuario_id_idx" ON "versiones_silabo" ("usuario_id");
CREATE INDEX "versiones_silabo_paralelo_id_idx" ON "versiones_silabo" ("paralelo_id");
CREATE INDEX "versiones_silabo_convocatoria_carrera_id_idx" ON "versiones_silabo" ("convocatoria_carrera_id");

COMMIT;
