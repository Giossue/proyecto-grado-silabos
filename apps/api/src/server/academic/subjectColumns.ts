import { versionOf } from "../http/contentVersion"

export const SUBJECT_COLUMNS = [
  "codigo_asignatura",
  "nombre_asignatura",
  "ciclo_asignatura",
  "creditos_asignatura",
  "horas_docencia",
  "horas_practicas",
  "horas_autonomas",
  "orden_asignatura_en_ciclo",
  "unidad_curricular_asignatura",
  "modalidad_asignatura",
  "genera_silabo_asignatura",
] as const

export type SubjectColumn = (typeof SUBJECT_COLUMNS)[number]
export type SubjectValue = string | number | boolean | null
const DECIMALS: ReadonlySet<SubjectColumn> = new Set(["creditos_asignatura", "horas_docencia", "horas_practicas", "horas_autonomas"])

export const subjectVersion = (columns: Record<SubjectColumn, SubjectValue>): string =>
  versionOf(SUBJECT_COLUMNS.map((column) => (DECIMALS.has(column) && columns[column] !== null ? Number(columns[column]) : columns[column])))
