-- Al finalizar un proceso, cada sílabo guarda quién era su docente: si después cambia el docente del paralelo, el sílabo de ese periodo sigue siendo de quien lo hizo.
BEGIN;

SET LOCAL lock_timeout = '15s';
LOCK TABLE "docentes_vigentes_silabo" IN ACCESS EXCLUSIVE MODE;

ALTER TABLE "silabos" ADD COLUMN "docente_cierre_id" UUID;
ALTER TABLE "silabos" ADD CONSTRAINT "silabos_docente_cierre_id_fk" FOREIGN KEY ("docente_cierre_id") REFERENCES "usuarios"("usuario_id") ON DELETE RESTRICT ON UPDATE NO ACTION;
CREATE INDEX "silabos_docente_cierre_id_idx" ON "silabos"("docente_cierre_id");

-- Los procesos ya finalizados: quien envió la última revisión; si no se envió, el docente de la copia guardada al finalizar; si no hay copia, el actual.
UPDATE "silabos" silabo
SET "docente_cierre_id" = coalesce(
      CASE WHEN silabo.estado_silabo IN ('en_revision', 'aprobado') THEN
        (SELECT revision.enviado_por FROM revisiones_silabo revision WHERE revision.silabo_id = silabo.silabo_id ORDER BY revision.numero_revision DESC LIMIT 1)
      END,
      (SELECT usuario.usuario_id FROM usuarios usuario
        WHERE lower(usuario.correo_electronico) = lower(silabo.datos_academicos_silabo #>> '{closed_document,identification,email}') LIMIT 1),
      CASE WHEN NOT silabo.datos_academicos_silabo ? 'closed_document' THEN
        (SELECT docente.usuario_id FROM docentes_vigentes_silabo docente WHERE docente.silabo_id = silabo.silabo_id LIMIT 1)
      END
    ),
    "datos_academicos_silabo" = (CASE jsonb_typeof(silabo.datos_academicos_silabo) WHEN 'object' THEN silabo.datos_academicos_silabo ELSE '{}'::jsonb END)
      || jsonb_build_object('closing', jsonb_build_object(
        'career', CASE WHEN (SELECT count(*) FROM carreras igual WHERE igual.nombre_carrera = carrera.nombre_carrera) > 1
          THEN carrera.nombre_carrera || ' · ' || coalesce(carrera.codigo_carrera, '') ELSE carrera.nombre_carrera END,
        'faculty', facultad.nombre_facultad))
FROM convocatorias_carreras convocatoria
  JOIN carreras carrera ON carrera.carrera_id = convocatoria.carrera_id
  LEFT JOIN facultades facultad ON facultad.facultad_id = carrera.facultad_id
WHERE convocatoria.convocatoria_carrera_id = silabo.convocatoria_carrera_id AND convocatoria.estado_convocatoria_carrera = 'cerrado';

-- Con el proceso abierto, el docente es el que tiene el paralelo; con el proceso finalizado, el que quedó guardado.
CREATE OR REPLACE VIEW "docentes_vigentes_silabo" AS
SELECT silabos.silabo_id, asignaciones_rol.usuario_id, asignaciones_rol.asignacion_rol_id, asignaciones_paralelo.asignacion_paralelo_id, silabos.paralelo_id
FROM silabos
  JOIN convocatorias_carreras ON convocatorias_carreras.convocatoria_carrera_id = silabos.convocatoria_carrera_id AND convocatorias_carreras.estado_convocatoria_carrera <> 'cerrado'
  JOIN asignaciones_paralelo ON asignaciones_paralelo.paralelo_id = silabos.paralelo_id AND asignaciones_paralelo.asignacion_paralelo_activa
  JOIN asignaciones_rol ON asignaciones_rol.asignacion_rol_id = asignaciones_paralelo.asignacion_rol_id AND asignaciones_rol.asignacion_rol_activa AND asignaciones_rol.rol::text = 'docente'
UNION ALL
SELECT silabos.silabo_id, silabos.docente_cierre_id,
  (SELECT rol.asignacion_rol_id FROM asignaciones_rol rol WHERE rol.usuario_id = silabos.docente_cierre_id AND rol.carrera_id = convocatorias_carreras.carrera_id
    AND rol.rol::text = 'docente' AND rol.asignacion_rol_activa LIMIT 1),
  NULL::uuid, silabos.paralelo_id
FROM silabos
  JOIN convocatorias_carreras ON convocatorias_carreras.convocatoria_carrera_id = silabos.convocatoria_carrera_id AND convocatorias_carreras.estado_convocatoria_carrera = 'cerrado'
WHERE silabos.docente_cierre_id IS NOT NULL;

COMMIT;
