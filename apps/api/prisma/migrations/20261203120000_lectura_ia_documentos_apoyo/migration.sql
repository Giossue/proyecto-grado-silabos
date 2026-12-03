-- Coordinación decide si el asistente del docente lee cada documento de apoyo; los que ya existen siguen leyéndose.
ALTER TABLE public.documentos_apoyo ADD COLUMN lectura_ia_activa boolean NOT NULL DEFAULT true;
