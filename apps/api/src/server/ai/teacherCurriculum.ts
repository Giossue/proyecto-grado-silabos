import { CURRICULAR_UNITS } from "@silabos/shared/schemas/academic"
import type { Db } from "../../prisma/db"
import { identificationNumber } from "../configuration/templatePresentation"
import type { PhpRecord } from "../configuration/phpValues"
import { mallaLabelSql } from "../syllabus/syllabusSql"

export type CurriculumSubject = {
  id: string
  code: string
  name: string
  cycle: number | null
  credits: string
  hoursAc: string
  hoursPae: string
  hoursAa: string
  unit: string | null
  prerequisites: string[]
}

export type Curriculum = { name: string; cycles: number; subjects: CurriculumSubject[] }

type SubjectRow = {
  id: string
  code: string
  name: string
  cycle: number | null
  credits: string | null
  hours_ac: string | null
  hours_pae: string | null
  hours_aa: string | null
  unit: string | null
}

export async function curriculumOn(db: Db, syllabusId: string): Promise<Curriculum | null> {
  const [malla] = await db.$queryRaw<{ id: string; name: string; cycles: number }[]>`select malla.malla_id::text as id, ${mallaLabelSql("malla")} as name, malla.numero_ciclos::int as cycles
    from silabos silabo
      inner join paralelos paralelo on paralelo.paralelo_id = silabo.paralelo_id
      inner join asignaturas asignatura on asignatura.asignatura_id = paralelo.asignatura_id
      inner join mallas malla on malla.malla_id = asignatura.malla_id
    where silabo.silabo_id = ${syllabusId}::uuid limit 1`
  if (!malla) return null
  const subjects = await db.$queryRaw<SubjectRow[]>`select asignatura_id::text as id, codigo_asignatura as code, nombre_asignatura as name, ciclo_asignatura::int as cycle,
      creditos_asignatura::text as credits, horas_docencia::text as hours_ac, horas_practicas::text as hours_pae, horas_autonomas::text as hours_aa,
      unidad_curricular_asignatura as unit
    from asignaturas where malla_id = ${malla.id}::uuid and asignatura_activa
    order by ciclo_asignatura asc nulls last, orden_asignatura_en_ciclo asc, nombre_asignatura asc`
  const requirements = await db.$queryRaw<{ subject: string; code: string }[]>`select requisito.asignatura_id::text as subject, previa.codigo_asignatura as code
    from requisitos_asignatura requisito
      inner join asignaturas previa on previa.asignatura_id = requisito.requisito_id
      inner join asignaturas actual on actual.asignatura_id = requisito.asignatura_id
    where actual.malla_id = ${malla.id}::uuid
    order by previa.ciclo_asignatura asc nulls last, previa.codigo_asignatura asc`
  return {
    name: malla.name,
    cycles: Number(malla.cycles),
    subjects: subjects.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      cycle: row.cycle === null ? null : Number(row.cycle),
      credits: identificationNumber(row.credits ?? ""),
      hoursAc: identificationNumber(row.hours_ac ?? ""),
      hoursPae: identificationNumber(row.hours_pae ?? ""),
      hoursAa: identificationNumber(row.hours_aa ?? ""),
      unit: row.unit === null ? null : (CURRICULAR_UNITS[row.unit] ?? null),
      prerequisites: requirements.filter((requirement) => requirement.subject === row.id).map((requirement) => requirement.code),
    })),
  }
}

export const subjectLabel = (curriculum: Curriculum | null, code: string): string => {
  const found = curriculum?.subjects.find((subject) => subject.code === code)
  return found === undefined ? code : `${code} ${found.name}`
}

const requiredBy = (curriculum: Curriculum, code: string): string[] =>
  curriculum.subjects.filter((subject) => subject.prerequisites.includes(code)).map((subject) => subject.code)

export function curriculumView(curriculum: Curriculum, cycle: number | null): PhpRecord {
  const shown = cycle === null ? curriculum.subjects : curriculum.subjects.filter((subject) => subject.cycle === cycle)
  return {
    malla: curriculum.name,
    ciclos: curriculum.cycles,
    asignaturas: shown.map((subject) => ({
      codigo: subject.code,
      nombre: subject.name,
      ciclo: subject.cycle,
      unidad: subject.unit,
      creditos: subject.credits,
      horas: { docencia: subject.hoursAc, practicas: subject.hoursPae, autonomas: subject.hoursAa },
      prerrequisitos: subject.prerequisites,
      es_prerrequisito_de: requiredBy(curriculum, subject.code),
    })),
  }
}
