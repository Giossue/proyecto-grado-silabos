-- Los textos y opciones que Coordinación guardaba por materia ya no se usan:
-- las opciones pasaron al banco de la carrera (20261202150000_opciones_al_banco)
-- y esos campos ahora los llena el docente. Solo se borran filas por materia;
-- los valores de los sílabos (silabo_id) no se tocan.
DELETE FROM valores_campo WHERE asignatura_id IS NOT NULL AND silabo_id IS NULL;
