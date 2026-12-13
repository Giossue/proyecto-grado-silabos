import type { TemplateForm } from "@silabos/shared/schemas/templateForm"
import { impactsOf, impactSummary, NO_IMPACT, type DraftImpact, type ImpactReads } from "../syllabus/templateImpact"
import type { StoredAnswers } from "../syllabus/teacherAnswersStore"
import { phpTrim, type PhpRecord } from "./phpValues"
import {
  adopt,
  blank,
  isDocument,
  matches,
  normalizeFieldDocument,
  plainText,
  responsesEnabled,
  responseTemplate,
  teacherOwnText,
  TemplateValidationError,
  withoutOwnOptions,
  type TemplateDefinition,
} from "./templateRuntime"
import { openShape, teacherEdits, writtenValue } from "./teacherText"

export { NO_IMPACT, type DraftImpact, type ImpactCareer, type ImpactCounts } from "../syllabus/templateImpact"

export const REHEARSAL_UNAVAILABLE = "No se pudo calcular qué sílabos cambian ahora."

export const UNAVAILABLE_IMPACT: DraftImpact = {
  affected: true,
  counted: false,
  message: REHEARSAL_UNAVAILABLE,
  in_progress: 0,
  keep: 0,
  lose: 0,
  back_to_draft: 0,
  careers: [],
}

export type RehearsedSyllabus = { id: string; state: string; subjectId?: string; career: string | null }

export interface RehearsalReads extends StoredAnswers, Pick<ImpactReads, "systemData"> {
  syllabi(processId: string): Promise<RehearsedSyllabus[]>
}

export interface RehearsalStore {
  pausedProcess(): Promise<string | null>
  rehearse<T>(work: (reads: RehearsalReads) => Promise<T>): Promise<T | null>
}

export function documentIsEmpty(value: unknown, definition: TemplateDefinition): boolean {
  return !isDocument(value) || phpTrim(plainText(value, definition)) === ""
}

export function fieldResponseNormalize(template: unknown, value: unknown, definition: TemplateDefinition, attribute = "value", definitionContent: unknown = null): PhpRecord {
  const held = writtenValue(template, value)
  if (teacherEdits(template)) return teacherOwnText(template, held, definition, attribute, definitionContent)
  const document = normalizeFieldDocument(held, definition, attribute)
  if (!responsesEnabled(definition)) return document
  const shaped = withoutOwnOptions(responseTemplate(normalizeFieldDocument(openShape(template), definition))) as PhpRecord
  if (blank(document)) return shaped
  if (!matches(shaped, document, "answer")) {
    throw new TemplateValidationError({ [attribute]: ["Complete solo los espacios de respuesta. El texto, los encabezados y la estructura los define Administración."] })
  }
  return withoutOwnOptions(adopt(shaped, document, false)) as PhpRecord
}

export async function rehearseImpact(store: RehearsalStore, next: TemplateForm): Promise<DraftImpact> {
  const processId = await store.pausedProcess()
  if (processId === null) return NO_IMPACT
  const impact = await store.rehearse(async (reads) => {
    const found = await impactsOf(next, await reads.syllabi(processId), reads)
    return impactSummary(found.map(({ syllabus, impact }) => ({ career: syllabus.career ?? "", impact })))
  })
  return impact ?? UNAVAILABLE_IMPACT
}
