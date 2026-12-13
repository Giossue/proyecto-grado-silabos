import { isDeepStrictEqual } from "node:util"
import { answerDocuments, formConditions, initialText, questionDocument } from "@silabos/shared/lib/formDocuments"
import { isFixedTable, syllabusForm, systemRule } from "@silabos/shared/lib/systemRules"
import { acceptedAnswers, isEmptyAnswer, validateAnswers, type TemplateAnswers } from "@silabos/shared/lib/templateAnswers"
import { formQuestions, type FormQuestion, type TemplateForm } from "@silabos/shared/schemas/templateForm"
import { Prisma } from "../../generated/prisma/client"
import { uuidList } from "../../prisma/sql"
import { isRecord } from "../configuration/phpValues"
import { evaluateConditions } from "../configuration/responseConditions"
import { resolveVariables } from "../configuration/templatePresentation"
import type { TemplateDefinition } from "../configuration/templateRuntime"
import { loadTemplate } from "../shared/templateStore"
import { identificationSource } from "./draftFieldStore"
import { identificationOf } from "./identificationCard"
import { SYLLABUS_ALIVE, WORK_SYLLABUS_COLUMNS, workSyllabus, type WorkSyllabusRow } from "./inProgressWork"
import type { WorkSyllabus } from "./inProgressWorkHelpers"
import { rowsOf, type Executor } from "./teacherSyllabusQueries"

export const RETURNED_STATES = ["en_revision", "aprobado"]

export type ImpactCounts = { in_progress: number; keep: number; lose: number; back_to_draft: number }
export type ImpactCareer = { name: string } & ImpactCounts
export type DraftImpact = { affected: boolean; counted: boolean; message?: string; careers: ImpactCareer[] } & ImpactCounts

export const NO_IMPACT: DraftImpact = { affected: false, counted: true, in_progress: 0, keep: 0, lose: 0, back_to_draft: 0, careers: [] }

export type ImpactSubject = { state: string; answers: Record<string, unknown>; data?: Record<string, string> }
export type SyllabusImpact = { affected: boolean; lost: boolean; backToDraft: boolean; answers: TemplateAnswers }
export type ImpactRow = WorkSyllabus & { answers: Record<string, unknown>; careerId: string; career: string }

const ownValue = (answers: Record<string, unknown>, clave: string): unknown => (Object.hasOwn(answers, clave) ? answers[clave] : undefined)

const blank = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  (typeof value === "string" && value.trim() === "") ||
  (Array.isArray(value) && value.length === 0) ||
  (isRecord(value) && Object.keys(value).length === 0)

function lostAnswers(form: TemplateForm, stored: Record<string, unknown>, kept: TemplateAnswers): boolean {
  const questions = new Map(formQuestions(form).map(({ question }) => [question.clave, question]))
  return Object.entries(stored).some(([clave, value]) => {
    const question = questions.get(clave)
    if (question === undefined ? blank(value) : isEmptyAnswer(question, value)) return false
    return !Object.hasOwn(kept, clave) || !isDeepStrictEqual(kept[clave], value)
  })
}

const filledByTeacher = (question: FormQuestion, kept: TemplateAnswers): boolean =>
  !isFixedTable(question) && !(isEmptyAnswer(question, ownValue(kept, question.clave)) && initialText(question) !== null)

function missingRequired(form: TemplateForm, kept: TemplateAnswers, data: Record<string, string>): boolean {
  const shown = syllabusForm(form, data)
  const questions = formQuestions(shown).map(({ question }) => question)
  const documents = answerDocuments(shown, kept)
  const fields = questions.map((question) => ({ key: question.clave, document: documents.get(question.clave) ?? questionDocument(question) }))
  const { hidden } = evaluateConditions(fields, formConditions(shown))
  const asked = new Set(questions.filter((question) => !hidden.has(question.clave) && filledByTeacher(question, kept)).map((question) => question.clave))
  return validateAnswers(shown, kept, { complete: true }).problems.some((problem) => asked.has(problem.clave))
}

export function syllabusImpact(form: TemplateForm, { state, answers, data = {} }: ImpactSubject): SyllabusImpact {
  const kept = acceptedAnswers(form, answers)
  const lost = lostAnswers(form, answers, kept)
  const returned = RETURNED_STATES.includes(state)
  const affected = lost || (returned && missingRequired(form, kept, data))
  return { affected, lost, backToDraft: affected && returned, answers: affected ? kept : answers }
}

export const needsSystemData = (form: TemplateForm, state: string): boolean =>
  RETURNED_STATES.includes(state) && formQuestions(form).some(({ question }) => systemRule(question) !== null)

export type ImpactReads = {
  storedAnswers(syllabusId: string): Promise<Record<string, unknown>>
  systemData?(syllabusId: string): Promise<Record<string, string>>
}

export async function impactsOf<T extends { id: string; state: string }>(form: TemplateForm, syllabi: T[], reads: ImpactReads): Promise<{ syllabus: T; impact: SyllabusImpact }[]> {
  const found: { syllabus: T; impact: SyllabusImpact }[] = []
  for (const syllabus of syllabi) {
    const data = needsSystemData(form, syllabus.state) && reads.systemData !== undefined ? await reads.systemData(syllabus.id) : undefined
    found.push({ syllabus, impact: syllabusImpact(form, { state: syllabus.state, answers: await reads.storedAnswers(syllabus.id), data }) })
  }
  return found
}

function byteOrder(left: string, right: string): number {
  return Buffer.compare(Buffer.from(left), Buffer.from(right))
}

const emptyCounts = (): ImpactCounts => ({ in_progress: 0, keep: 0, lose: 0, back_to_draft: 0 })

export function impactSummary(rows: { career: string; impact: SyllabusImpact }[]): DraftImpact {
  if (!rows.some(({ impact }) => impact.affected)) return NO_IMPACT
  const total = emptyCounts()
  const careers = new Map<string, ImpactCareer>()
  for (const { career, impact } of rows) {
    const row: ImpactCounts = { in_progress: 1, keep: impact.affected ? 0 : 1, lose: impact.lost ? 1 : 0, back_to_draft: impact.backToDraft ? 1 : 0 }
    const entry = careers.get(career) ?? { name: career, ...emptyCounts() }
    for (const key of Object.keys(row) as (keyof ImpactCounts)[]) {
      total[key] += row[key]
      entry[key] += row[key]
    }
    careers.set(career, entry)
  }
  return { affected: true, counted: true, ...total, careers: [...careers.keys()].sort(byteOrder).map((name) => careers.get(name) as ImpactCareer) }
}

export const openConvocationsOf = (processId: string): Prisma.Sql =>
  Prisma.sql`convocatoria.convocatoria_universidad_id = ${processId}::uuid and convocatoria.estado_convocatoria_carrera = 'abierto'`

export const convocationsIn = (ids: string[]): Prisma.Sql => (ids.length === 0 ? Prisma.sql`false` : Prisma.sql`convocatoria.convocatoria_carrera_id in (${uuidList(ids)})`)

type ImpactQueryRow = WorkSyllabusRow & { answers: string | null; career_id: string; career: string }

function storedAnswersOf(text: string | null): Record<string, unknown> {
  const decoded: unknown = text === null ? null : JSON.parse(text)
  return isRecord(decoded) ? decoded : {}
}

export async function impactSyllabi(executor: Executor, convocations: Prisma.Sql, lock: boolean): Promise<ImpactRow[]> {
  const rows = await rowsOf<ImpactQueryRow>(
    executor,
    Prisma.sql`select ${WORK_SYLLABUS_COLUMNS}, silabos.respuestas_silabo::text as answers, convocatoria.carrera_id::text as career_id, carrera.nombre_carrera as career
      from silabos
        inner join convocatorias_carreras convocatoria on convocatoria.convocatoria_carrera_id = silabos.convocatoria_carrera_id
        inner join carreras carrera on carrera.carrera_id = convocatoria.carrera_id
      where ${convocations} and ${SYLLABUS_ALIVE}
      order by silabos.silabo_id asc ${lock ? Prisma.sql`for update of silabos` : Prisma.empty}`,
  )
  return rows.map((row) => ({ ...workSyllabus(row), answers: storedAnswersOf(row.answers), careerId: row.career_id, career: row.career }))
}

export function systemDataOn(executor: Executor): (syllabusId: string) => Promise<Record<string, string>> {
  let definition: Promise<TemplateDefinition | null> | undefined
  return async (syllabusId) => {
    definition ??= loadTemplate(executor).then((template) => template?.definition ?? null)
    const loaded = await definition
    if (loaded === null) return {}
    const card = await identificationSource(executor, syllabusId)
    return resolveVariables(loaded, { identification: identificationOf(card), academic_context: card.context })
  }
}
