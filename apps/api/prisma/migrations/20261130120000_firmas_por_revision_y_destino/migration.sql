ALTER TABLE "firmas_silabo"
  DROP CONSTRAINT "firmas_silabo_silabo_id_firmado_como_unica",
  ADD CONSTRAINT "firmas_silabo_revision_silabo_id_firmado_como_unica" UNIQUE ("revision_silabo_id", "firmado_como");

ALTER TABLE "revisiones_silabo"
  ADD COLUMN "correccion_destino" varchar(16),
  ADD COLUMN "firma_docente_final" boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT "revisiones_silabo_correccion_destino_check"
    CHECK ("correccion_destino" IS NULL OR "correccion_destino" IN ('biblioteca', 'coordinacion'));

ALTER TABLE "envios_biblioteca"
  ADD COLUMN "verificacion_origen_id" uuid,
  ADD CONSTRAINT "envios_biblioteca_verificacion_origen_id_fk"
    FOREIGN KEY ("verificacion_origen_id") REFERENCES "revisiones_silabo" ("revision_silabo_id") ON DELETE RESTRICT;

CREATE INDEX "envios_biblioteca_verificacion_origen_id_idx" ON "envios_biblioteca" ("verificacion_origen_id");
