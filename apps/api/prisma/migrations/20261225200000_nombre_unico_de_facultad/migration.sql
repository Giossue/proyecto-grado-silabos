-- No puede haber dos facultades con el mismo nombre; mayúsculas, tildes y espacios de los lados no cuentan como diferencia.
CREATE UNIQUE INDEX "facultades_nombre_facultad_unica" ON "facultades" (lower(translate(btrim("nombre_facultad"), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunAEIOUUN')));
