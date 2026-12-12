import { isDeepStrictEqual } from "node:util"
import { withoutCellAligns } from "@silabos/shared/lib/tableAlignment"
import { acceptedAnswers } from "@silabos/shared/lib/templateAnswers"
import { formQuestions, type FormQuestion, type TemplateForm } from "@silabos/shared/schemas/templateForm"
import type { StoredAnswers } from "../syllabus/teacherAnswersStore"
import { storedForm } from "./formTemplate"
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

export const REHEARSAL_UNAVAILABLE = "No se pudo calcular qué sílabos cambian ahora."
const SENT_STATES = ["en_revision", "correccion_solicitada", "aprobado"]

export type ImpactCounts = { in_progress: number; keep: number; lose: number; back_to_draft: number }
export type ImpactCareer = { name: string } & ImpactCounts
export type DraftImpact = { affected: boolean; counted: boolean; message?: string; careers: ImpactCareer[] } & ImpactCounts

export const NO_IMPACT: DraftImpact = { affected: false, counted: true, in_progress: 0, keep: 0, lose: 0, back_to_draft: 0, careers: [] }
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

export type RehearsedSyllabus = { id: string; state: string; subjectId: string; career: string | null }

export interface RehearsalReads extends StoredAnswers {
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

function byteOrder(left: string, right: string): number {
  return Buffer.compare(Buffer.from(left), Buffer.from(right))
}

const unaligned = (question: FormQuestion): FormQuestion => (question.tipo === "tabla" ? { ...question, ajustes: { ...question.ajustes, cuadricula: withoutCellAligns(question.ajustes.cuadricula) } } : question)

function sameForTeachers(current: TemplateForm, next: TemplateForm): boolean {
  const asked = (form: TemplateForm) => ({
    secciones: form.secciones.map(({ clave, titulo }) => ({ clave, titulo })),
    preguntas: formQuestions(form).map(({ section, question }) => ({ ...unaligned(question), seccion: section.clave })),
  })
  return isDeepStrictEqual(asked(current), asked(next))
}

export async function rehearseImpact(store: RehearsalStore, next: TemplateForm): Promise<DraftImpact> {
  const processId = await store.pausedProcess()
  if (processId === null) return NO_IMPACT
  const impact = await store.rehearse(async (reads) => {
    const form = storedForm(await reads.templateForm())
    if (sameForTeachers(form, next)) return NO_IMPACT
    const syllabi = await reads.syllabi(processId)
    if (syllabi.length === 0) return NO_IMPACT
    const total: ImpactCounts = { in_progress: 0, keep: 0, lose: 0, back_to_draft: 0 }
    const careers = new Map<string, ImpactCareer>()
    for (const syllabus of syllabi) {
      const career = syllabus.career ?? ""
      const held = acceptedAnswers(form, await reads.storedAnswers(syllabus.id))
      const lost = Object.keys(acceptedAnswers(next, held)).length < Object.keys(held).length
      const row: ImpactCounts = { in_progress: 1, keep: lost ? 0 : 1, lose: lost ? 1 : 0, back_to_draft: SENT_STATES.includes(syllabus.state) ? 1 : 0 }
      const entry = careers.get(career) ?? { name: career, in_progress: 0, keep: 0, lose: 0, back_to_draft: 0 }
      for (const key of Object.keys(row) as (keyof ImpactCounts)[]) {
        total[key] += row[key]
        entry[key] += row[key]
      }
      careers.set(career, entry)
    }
    const sorted = [...careers.keys()].sort(byteOrder).map((name) => careers.get(name) as ImpactCareer)
    const result: DraftImpact = { affected: true, counted: true, ...total, careers: sorted }
    return result
  })
  return impact ?? UNAVAILABLE_IMPACT
}
