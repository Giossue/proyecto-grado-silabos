-- Administración abre el proceso de sílabos en todas las carreras activas.
-- Con un proceso abierto o pausado, cada carrera activa sin fila queda con su
-- proceso de carrera abierto. Los sílabos los crean los caminos que ya existen.
INSERT INTO convocatorias_carreras (convocatoria_carrera_id, carrera_id, estado_convocatoria_carrera, convocatoria_universidad_id)
SELECT uuidv7(), carreras.carrera_id, 'abierto', convocatorias_universidad.convocatoria_universidad_id
FROM convocatorias_universidad
CROSS JOIN carreras
WHERE convocatorias_universidad.estado_convocatoria_universidad IN ('abierto', 'pausado')
  AND carreras.carrera_activa = true
ORDER BY carreras.carrera_id
ON CONFLICT (carrera_id, convocatoria_universidad_id) DO NOTHING;
