-- La fecha de entrega la elige el docente en su borrador y la de revisión la elige Coordinación al aprobar.
-- Las dos quedan vacías en lo existente: el documento de esas revisiones sigue usando las marcas de tiempo de antes.
ALTER TABLE silabos ADD COLUMN fecha_entrega date;
ALTER TABLE revisiones_coordinacion ADD COLUMN fecha_revision date;
