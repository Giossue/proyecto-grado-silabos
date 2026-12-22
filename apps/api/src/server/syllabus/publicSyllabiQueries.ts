import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import type { PublicCareer, PublicPeriod, PublicSyllabiStore, PublicSyllabus } from "./publicSyllabi"
import { careerLabelSql, PARALLEL_CODE, PARALLEL_SHIFT, SUBJECT_CODE, SUBJECT_NAME, SYLLABUS_JOINS } from "./syllabusSql"
import { rowsOf } from "./teacherSyllabusQueries"

const APPROVED = Prisma.sql`silabos.estado_silabo = 'aprobado'`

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
    careers(periodId) {
      return rowsOf<PublicCareer>(
        db,
        Prisma.sql`select carrera.carrera_id::text as id, ${careerLabelSql("carrera")} as name, facultad.nombre_facultad as faculty, count(*)::int as syllabi
          from silabos ${SYLLABUS_JOINS} inner join facultades facultad on facultad.facultad_id = carrera.facultad_id
          where ${APPROVED} and proceso.periodo_academico_id = ${periodId}::uuid
          group by carrera.carrera_id, carrera.nombre_carrera, carrera.codigo_carrera, facultad.nombre_facultad
          order by carrera.nombre_carrera, carrera.codigo_carrera`,
      )
    },
    async syllabi(periodId, careerId) {
      const rows = await rowsOf<PublicSyllabus & { career: string }>(
        db,
        Prisma.sql`select silabos.silabo_id::text as id, ${SUBJECT_NAME} as subject, ${SUBJECT_CODE} as code, asignatura.ciclo_asignatura::int as cycle,
            ${PARALLEL_CODE} as parallel, ${PARALLEL_SHIFT} as shift, ${careerLabelSql("carrera")} as career
          from silabos ${SYLLABUS_JOINS}
          where ${APPROVED} and proceso.periodo_academico_id = ${periodId}::uuid and carrera.carrera_id = ${careerId}::uuid
          order by 4, 2, 5`,
      )
      const [first] = rows
      if (first === undefined) return null
      return { career: first.career, syllabi: rows.map(({ id, subject, code, cycle, parallel, shift }) => ({ id, subject, code, cycle, parallel, shift })) }
    },
    async revision(periodId, syllabusId) {
      const [row] = await rowsOf<{ id: string }>(
        db,
        Prisma.sql`select revision.revision_silabo_id::text as id from silabos ${SYLLABUS_JOINS}
          inner join revisiones_silabo revision on revision.silabo_id = silabos.silabo_id
          where ${APPROVED} and proceso.periodo_academico_id = ${periodId}::uuid and silabos.silabo_id = ${syllabusId}::uuid
          order by revision.numero_revision desc limit 1`,
      )
      return row?.id ?? null
    },
  }
}
