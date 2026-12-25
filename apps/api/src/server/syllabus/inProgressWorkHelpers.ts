import type { PhpRecord } from "../configuration/phpValues"

export class GenerationRejected extends Error {
  constructor(readonly errors: Record<string, string[]>) {
    super("generation rejected")
  }
}

export type GenerateOptions = { subjectId?: string | null; subjectIds?: string[] | null; parallelId?: string | null; allowEmpty?: boolean; skipIncomplete?: boolean; notifyTeacher?: boolean }

/** Los que un cambio de datos o de plantilla devuelve a borrador; los demás ya están en manos del docente. */
export const RETURNED_STATES = ["en_revision", "aprobado"]
export const CAREER_PATHS = ["career.name", "career.faculty", "career.faculty_logo"]
export const DOCUMENT_PATHS = [
  "subject.name",
  "subject.code",
  "subject.cycle",
  "subject.organization_unit",
  "subject.credits",
  "subject.total_hours",
  "subject.hours_ac",
  "subject.hours_pae",
  "subject.hours_aa",
  "subject.prerequisites",
  "scheduled_subject.modality",
]
export type WorkScope = { careerIds?: string | string[] | null; subjectIds?: string[] | null }

export type WorkSyllabus = { id: string; convocationId: string; parallelId: string; state: string; context: PhpRecord; started: boolean; version: number }

export function requestBoolean(value: unknown): boolean {
  if (value === true) return true
  if (typeof value === "number") return value === 1
  if (typeof value !== "string") return false
  return ["1", "true", "on", "yes"].includes(value.trim().toLowerCase())
}

export function removalRequired(count: number): Record<string, string[]> {
  return {
    purge_required: [
      count === 1
        ? "Este cambio eliminará 1 sílabo sin iniciar de esta materia. El docente recibirá un aviso."
        : `Este cambio eliminará ${count} sílabos sin iniciar de esta materia. Cada docente recibirá un aviso.`,
    ],
    purge_count: [String(count)],
  }
}
