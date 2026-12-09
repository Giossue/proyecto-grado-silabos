import type { Db } from "../../prisma/db"
import { CURRICULAR_UNITS } from "../academic/structure"
import { phpCompareStrings } from "../syllabus/syllabusDetailQueries"
import { mallaLabelSql } from "../syllabus/syllabusSql"
import type { PhpRecord } from "./phpValues"
import { subjectTotalHours } from "../academic/subjectHours"

export type SubjectContextRow = {
  id: string
  code: string
  name: string
  cycle: number | null
  position: number | null
  unit: string | null
  credits: string | null
  hours_ac: string | null
  hours_pae: string | null
  hours_aa: string | null
  career_id: string
  career_code: string
  career_name: string
  curriculum_id: string
  curriculum_name: string
  cycle_count: number
  faculty_id: string
  faculty: string | null
  faculty_logo: string | null
}

export type SubjectRequirementRow = { code: string }

function requirementCodes(requirements: SubjectRequirementRow[]): string[] {
  return requirements.map((requirement) => requirement.code).sort(phpCompareStrings)
}

export function subjectAcademicContext(subject: SubjectContextRow, requirements: SubjectRequirementRow[]): PhpRecord {
  return {
    schema_version: 6,
    career: {
      id: subject.career_id,
      code: subject.career_code,
      name: subject.career_name,
      faculty: subject.faculty,
      faculty_id: subject.faculty_id,
      faculty_logo: subject.faculty_logo,
    },
    curriculum: { id: subject.curriculum_id, name: subject.curriculum_name, cycle_count: subject.cycle_count },
    subject: {
      id: subject.id,
      code: subject.code,
      name: subject.name,
      cycle: subject.cycle,
      position: subject.position,
      organization_unit: subject.unit === null ? null : (CURRICULAR_UNITS[subject.unit] ?? null),
      credits: subject.credits,
      total_hours: subjectTotalHours(subject.hours_ac, subject.hours_pae, subject.hours_aa),
      hours_ac: subject.hours_ac,
      hours_pae: subject.hours_pae,
      hours_aa: subject.hours_aa,
      prerequisites: requirementCodes(requirements),
    },
  }
}

export async function loadSubjectContext(db: Db, subjectId: string): Promise<PhpRecord | null> {
  const [subject] = await db.$queryRaw<SubjectContextRow[]>`select asignatura.asignatura_id::text as id, asignatura.codigo_asignatura as code, asignatura.nombre_asignatura as name,
        asignatura.ciclo_asignatura as cycle, asignatura.orden_asignatura_en_ciclo as position, asignatura.unidad_curricular_asignatura as unit,
        to_char(asignatura.creditos_asignatura, 'FM999999990.00') as credits,
        to_char(asignatura.horas_docencia, 'FM999999990.00') as hours_ac, to_char(asignatura.horas_practicas, 'FM999999990.00') as hours_pae,
        to_char(asignatura.horas_autonomas, 'FM999999990.00') as hours_aa,
        carrera.carrera_id::text as career_id, carrera.codigo_carrera as career_code, carrera.nombre_carrera as career_name,
        malla.malla_id::text as curriculum_id, ${mallaLabelSql("malla")} as curriculum_name, malla.numero_ciclos as cycle_count, carrera.facultad_id::text as faculty_id, facultad.nombre_facultad as faculty,
        archivo.hash_archivo as faculty_logo
      from asignaturas asignatura
        inner join mallas malla on malla.malla_id = asignatura.malla_id
        inner join carreras carrera on carrera.carrera_id = asignatura.carrera_id
        left join facultades facultad on facultad.facultad_id = carrera.facultad_id
        left join archivos archivo on archivo.archivo_id = facultad.logo_archivo_id
      where asignatura.asignatura_id = ${subjectId}::uuid limit 1`
  if (!subject) return null
  const requirements = await db.$queryRaw<SubjectRequirementRow[]>`select previa.codigo_asignatura as code
      from requisitos_asignatura requisito inner join asignaturas previa on previa.asignatura_id = requisito.requisito_id
      where requisito.asignatura_id = ${subjectId}::uuid`
  return subjectAcademicContext({ ...subject, cycle_count: Number(subject.cycle_count) }, requirements)
}
