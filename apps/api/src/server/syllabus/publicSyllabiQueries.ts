import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import type { ApprovedRow, CareerRow, FacultyRow, PublicPeriod, PublicSyllabiStore, PublishedRevision, SubjectRow } from "./publicSyllabi"
import { careerLabelSql, PARALLEL_CODE, PARALLEL_SHIFT, SUBJECT_CODE, SUBJECT_NAME, SYLLABUS_JOINS } from "./syllabusSql"
import { rowsOf } from "./teacherSyllabusQueries"

const APPROVED = Prisma.sql`silabos.estado_silabo = 'aprobado'`
const CURRICULUM = Prisma.sql`malla.malla_id::text as curriculum_id, malla.codigo_malla as curriculum_code, malla.modalidad_malla as modality`

export function createPublicSyllabiStore(db: Db): PublicSyllabiStore {
  return {
    async period(today) {
      const [row] = await rowsOf<PublicPeriod>(
        db,
        Prisma.sql`select periodo.periodo_academico_id::text as id, periodo.codigo_periodo_academico as code, to_char(periodo.fecha_fin_periodo, 'YYYY-MM-DD') as ends_on
          from silabos ${SYLLABUS_JOINS} where ${APPROVED} and periodo.fecha_fin_periodo >= ${today}::date
          order by periodo.fecha_inicio_periodo asc limit 1`,
      )
      return row ?? null
    },
    faculties() {
      return rowsOf<FacultyRow>(
        db,
        Prisma.sql`select facultad.facultad_id::text as faculty_id, facultad.nombre_facultad as faculty, facultad.logo_archivo_id is not null as logo,
            carrera.carrera_id::text as career_id, case when carrera.carrera_id is null then null else ${careerLabelSql("carrera")} end as career
          from facultades facultad left join carreras carrera on carrera.facultad_id = facultad.facultad_id and carrera.carrera_activa
          where facultad.facultad_activa
          order by facultad.nombre_facultad, carrera.nombre_carrera, carrera.codigo_carrera`,
      )
    },
    published(periodId) {
      return rowsOf<{ career_id: string; total: number }>(
        db,
        Prisma.sql`select carrera.carrera_id::text as career_id, count(*)::int as total from silabos ${SYLLABUS_JOINS}
          where ${APPROVED} and proceso.periodo_academico_id = ${periodId}::uuid group by carrera.carrera_id`,
      )
    },
    async career(careerId) {
      const [row] = await rowsOf<CareerRow>(
        db,
        Prisma.sql`select ${careerLabelSql("carrera")} as career, facultad.nombre_facultad as faculty, facultad.facultad_id::text as faculty_id, facultad.logo_archivo_id is not null as logo
          from carreras carrera inner join facultades facultad on facultad.facultad_id = carrera.facultad_id
          where carrera.carrera_id = ${careerId}::uuid and carrera.carrera_activa and facultad.facultad_activa`,
      )
      return row ?? null
    },
    subjects(careerId) {
      return rowsOf<SubjectRow>(
        db,
        Prisma.sql`select ${CURRICULUM}, asignatura.asignatura_id::text as subject_id, paralelo.paralelo_id::text as parallel_id, asignatura.nombre_asignatura as subject,
            asignatura.codigo_asignatura as code, asignatura.ciclo_asignatura::int as cycle, paralelo.codigo_paralelo as parallel, paralelo.jornada_paralelo as shift
          from asignaturas asignatura inner join mallas malla on malla.malla_id = asignatura.malla_id left join paralelos paralelo on paralelo.asignatura_id = asignatura.asignatura_id
          where asignatura.carrera_id = ${careerId}::uuid and asignatura.asignatura_activa and asignatura.genera_silabo_asignatura and malla.estado_malla <> 'cerrada'
          order by asignatura.ciclo_asignatura, asignatura.orden_asignatura_en_ciclo, asignatura.nombre_asignatura, paralelo.codigo_paralelo`,
      )
    },
    approved(periodId, careerId) {
      return rowsOf<ApprovedRow>(
        db,
        Prisma.sql`select ${CURRICULUM}, silabos.silabo_id::text as id, silabos.paralelo_id::text as parallel_id, ${SUBJECT_NAME} as subject, ${SUBJECT_CODE} as code,
            asignatura.ciclo_asignatura::int as cycle, ${PARALLEL_CODE} as parallel, ${PARALLEL_SHIFT} as shift
          from silabos ${SYLLABUS_JOINS} inner join mallas malla on malla.malla_id = asignatura.malla_id
          where ${APPROVED} and proceso.periodo_academico_id = ${periodId}::uuid and carrera.carrera_id = ${careerId}::uuid`,
      )
    },
    async revision(periodId, syllabusId) {
      const [row] = await rowsOf<PublishedRevision>(
        db,
        Prisma.sql`select revision.revision_silabo_id::text as id, ${SUBJECT_NAME} as subject, ${PARALLEL_CODE} as parallel from silabos ${SYLLABUS_JOINS}
          inner join revisiones_silabo revision on revision.silabo_id = silabos.silabo_id
          where ${APPROVED} and proceso.periodo_academico_id = ${periodId}::uuid and silabos.silabo_id = ${syllabusId}::uuid
            and exists (select 1 from facultades activa where activa.facultad_id = carrera.facultad_id and activa.facultad_activa and carrera.carrera_activa)
          order by revision.numero_revision desc limit 1`,
      )
      return row ?? null
    },
  }
}
