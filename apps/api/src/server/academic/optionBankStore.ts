import { Prisma } from "../../generated/prisma/client"
import { appliesToSubject, type NamedOptionEntry, type OptionSubject } from "@silabos/shared/lib/optionBank"
import type { Db } from "../../prisma/db"
import { optionVersion, type OptionBankInput } from "./optionBank"

type EntryRow = { id: string; name: string | null; options: unknown; targets: unknown; cycles: unknown; subjects: unknown }

const textsOf = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [])

const cyclesOf = (value: unknown): number[] => (Array.isArray(value) ? value.filter((item): item is number => Number.isInteger(item)) : [])

const entryOf = (row: EntryRow): NamedOptionEntry => ({ id: row.id, name: row.name, options: textsOf(row.options), targets: textsOf(row.targets), cycles: cyclesOf(row.cycles), subjects: textsOf(row.subjects) })

const COLUMNS = Prisma.sql`opcion_banco_id::text as id, nombre_opcion as name, textos_opcion as options, destinos_opcion as targets, ciclos_opcion as cycles, asignaturas_opcion as subjects`

export async function optionBankFor(db: Db, careerId: string): Promise<NamedOptionEntry[]> {
  const rows = await db.$queryRaw<EntryRow[]>`select ${COLUMNS}
    from opciones_banco_carrera
    where carrera_id = ${careerId}::uuid
    order by creado_en asc, opcion_banco_id asc`
  return rows.map(entryOf)
}

/** Only the groups for the subject of the syllabus (its cycle or the subject chosen by name), as the teacher sees them. */
export async function optionBankForSyllabus(db: Db, syllabusId: string): Promise<NamedOptionEntry[]> {
  const [subject] = await db.$queryRaw<{ careerId: string; id: string; cycle: number | null }[]>`select a.carrera_id::text as "careerId", a.asignatura_id::text as id, a.ciclo_asignatura as cycle
    from silabos s inner join paralelos p on p.paralelo_id = s.paralelo_id inner join asignaturas a on a.asignatura_id = p.asignatura_id
    where s.silabo_id = ${syllabusId}::uuid`
  if (subject === undefined) return []
  return (await optionBankFor(db, subject.careerId)).filter((entry) => appliesToSubject(entry, subject))
}

/** Subjects of the career's current curricula, to choose them for a group. */
export function careerSubjects(db: Db, careerId: string): Promise<OptionSubject[]> {
  return db.$queryRaw<OptionSubject[]>`select a.asignatura_id::text as id, a.codigo_asignatura as code, a.nombre_asignatura as name, a.ciclo_asignatura as cycle, m.codigo_malla as malla
    from asignaturas a inner join mallas m on m.malla_id = a.malla_id
    where a.carrera_id = ${careerId}::uuid and m.estado_malla = 'vigente' and a.asignatura_activa = true
    order by a.ciclo_asignatura asc nulls last, m.codigo_malla asc, a.orden_asignatura_en_ciclo asc, a.nombre_asignatura asc`
}

export async function optionBankCareer(db: Db, optionId: string): Promise<string | null> {
  const [row] = await db.$queryRaw<{ careerId: string }[]>`select carrera_id::text as "careerId" from opciones_banco_carrera where opcion_banco_id = ${optionId}::uuid limit 1`
  return row?.careerId ?? null
}

export async function insertOptionBankEntry(db: Db, optionId: string, careerId: string, input: OptionBankInput): Promise<NamedOptionEntry> {
  const [row] = await db.$queryRaw<EntryRow[]>`insert into opciones_banco_carrera (opcion_banco_id, carrera_id, nombre_opcion, textos_opcion, destinos_opcion, ciclos_opcion, asignaturas_opcion)
    select ${optionId}::uuid, ${careerId}::uuid, ${input.name}, ${JSON.stringify(input.options)}::jsonb, ${JSON.stringify(input.targets)}::jsonb,
      ${JSON.stringify(input.cycles)}::jsonb, ${JSON.stringify(input.subjects)}::jsonb
    returning ${COLUMNS}`
  return entryOf(row)
}

export async function updateOptionBankRow(db: Db, optionId: string, input: OptionBankInput, edited: string | null = null): Promise<NamedOptionEntry | "changed" | null> {
  if (edited !== null) {
    const [current] = await db.$queryRaw<EntryRow[]>`select ${COLUMNS} from opciones_banco_carrera where opcion_banco_id = ${optionId}::uuid for update`
    if (current !== undefined && optionVersion(entryOf(current)) !== edited) return "changed"
  }
  const [row] = await db.$queryRaw<EntryRow[]>`update opciones_banco_carrera
    set nombre_opcion = ${input.name}, textos_opcion = ${JSON.stringify(input.options)}::jsonb, destinos_opcion = ${JSON.stringify(input.targets)}::jsonb,
      ciclos_opcion = ${JSON.stringify(input.cycles)}::jsonb, asignaturas_opcion = ${JSON.stringify(input.subjects)}::jsonb
    where opcion_banco_id = ${optionId}::uuid
    returning ${COLUMNS}`
  return row === undefined ? null : entryOf(row)
}

export async function deleteOptionBankRow(db: Db, optionId: string): Promise<void> {
  await db.$executeRaw(Prisma.sql`delete from opciones_banco_carrera where opcion_banco_id = ${optionId}::uuid`)
}
