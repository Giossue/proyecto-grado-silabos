SELECT
  silabos.silabo_id,
  asignaciones_rol.usuario_id,
  asignaciones_rol.asignacion_rol_id,
  asignaciones_paralelo.asignacion_paralelo_id,
  silabos.paralelo_id
FROM
  (
    (
      (
        silabos
        JOIN convocatorias_carreras ON (
          (
            (
              convocatorias_carreras.convocatoria_carrera_id = silabos.convocatoria_carrera_id
            )
            AND (
              (
                convocatorias_carreras.estado_convocatoria_carrera
              ) :: text <> 'cerrado' :: text
            )
          )
        )
      )
      JOIN asignaciones_paralelo ON (
        (
          (
            asignaciones_paralelo.paralelo_id = silabos.paralelo_id
          )
          AND asignaciones_paralelo.asignacion_paralelo_activa
        )
      )
    )
    JOIN asignaciones_rol ON (
      (
        (
          asignaciones_rol.asignacion_rol_id = asignaciones_paralelo.asignacion_rol_id
        )
        AND asignaciones_rol.asignacion_rol_activa
        AND ((asignaciones_rol.rol) :: text = 'docente' :: text)
      )
    )
  )
UNION
ALL
SELECT
  silabos.silabo_id,
  silabos.docente_cierre_id AS usuario_id,
  (
    SELECT
      rol.asignacion_rol_id
    FROM
      asignaciones_rol rol
    WHERE
      (
        (rol.usuario_id = silabos.docente_cierre_id)
        AND (
          rol.carrera_id = convocatorias_carreras.carrera_id
        )
        AND ((rol.rol) :: text = 'docente' :: text)
        AND rol.asignacion_rol_activa
      )
    LIMIT
      1
  ) AS asignacion_rol_id,
  NULL :: uuid AS asignacion_paralelo_id,
  silabos.paralelo_id
FROM
  (
    silabos
    JOIN convocatorias_carreras ON (
      (
        (
          convocatorias_carreras.convocatoria_carrera_id = silabos.convocatoria_carrera_id
        )
        AND (
          (
            convocatorias_carreras.estado_convocatoria_carrera
          ) :: text = 'cerrado' :: text
        )
      )
    )
  )
WHERE
  (silabos.docente_cierre_id IS NOT NULL);