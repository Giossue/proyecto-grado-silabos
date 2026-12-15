import { isDeepStrictEqual } from "node:util"
import { answerDocuments, formConditions, initialText, questionDocument, referencedQuestions } from "@silabos/shared/lib/formDocuments"
import { isFixedTable, syllabusForm, systemRule } from "@silabos/shared/lib/systemRules"
import { acceptedAnswers, isEmptyAnswer, validateAnswers, type TemplateAnswers } from "@silabos/shared/lib/templateAnswers"
import { formQuestions, templateFormSchema, type FormQuestion, type TemplateForm } from "@silabos/shared/schemas/templateForm"
import { Prisma } from "../../generated/prisma/client"
import { uuidList } from "../../prisma/sql"
import { canonicalJson } from "../documents/canonicalJson"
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

export type WordDocument = { id: string | null; sha256: string | null }
export type SentVersion = { form: unknown; word: WordDocument | null }
export type ImpactSubject = { state: string; answers: Record<string, unknown>; data?: Record<string, string>; sent?: SentVersion }
export type SyllabusImpact = { affected: boolean; lost: boolean; backToDraft: boolean; answers: TemplateAnswers }
export type ImpactRow = WorkSyllabus & { answers: Record<string, unknown>; careerId: string; career: string; sent?: SentVersion }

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
  const referenced = referencedQuestions(shown)
  const fields = questions.map((question) => ({ key: question.clave, document: documents.get(question.clave) ?? questionDocument(question, referenced) }))
  const { hidden } = evaluateConditions(fields, formConditions(shown))
  const asked = new Set(questions.filter((question) => !hidden.has(question.clave) && filledByTeacher(question, kept)).map((question) => question.clave))
  return validateAnswers(shown, kept, { complete: true }).problems.some((problem) => asked.has(problem.clave))
}

const without = (value: unknown, ignored: string): unknown => (isRecord(value) ? Object.fromEntries(Object.entries(value).filter(([key]) => key !== ignored)) : value)

function formWithoutHelp(form: unknown): string | null {
  if (!isRecord(form) || !Array.isArray(form.secciones)) return null
  const sections = form.secciones.map((section) =>
    isRecord(section) && Array.isArray(section.preguntas) ? { ...(without(without(section, "ia_puede_leer"), "descripcion") as Record<string, unknown>), preguntas: section.preguntas.map((question) => without(question, "ayuda")) } : null,
  )
  return sections.includes(null) ? null : canonicalJson({ ...form, secciones: sections })
}

function formChanged(form: TemplateForm, sent: unknown): boolean {
  const parsed = templateFormSchema.safeParse(sent)
  const before = formWithoutHelp(parsed.success ? parsed.data : sent)
  return before !== null && before !== formWithoutHelp(form)
}

function wordChanged(sent: WordDocument | null, current: WordDocument | null): boolean {
  if (sent === null || (sent.sha256 === null && sent.id === null)) return false
  if (current === null) return true
  if (sent.sha256 !== null && current.sha256 !== null) return sent.sha256 !== current.sha256
  return sent.id !== current.id
}

const sentDiffers = (form: TemplateForm, word: WordDocument | null, sent: SentVersion | undefined): boolean =>
  sent !== undefined && (formChanged(form, sent.form) || wordChanged(sent.word, word))

export function syllabusImpact(form: TemplateForm, { state, answers, data = {}, sent }: ImpactSubject, word: WordDocument | null = null): SyllabusImpact {
  const kept = acceptedAnswers(form, answers)
  const lost = lostAnswers(form, answers, kept)
  const returned = RETURNED_STATES.includes(state)
  const affected = lost || (returned && (sentDiffers(form, word, sent) || missingRequired(form, kept, data)))
  return { affected, lost, backToDraft: affected && returned, answers: affected ? kept : answers }
}

export const needsSystemData = (form: TemplateForm, state: string): boolean =>
  RETURNED_STATES.includes(state) && formQuestions(form).some(({ question }) => systemRule(question) !== null)

export type ImpactReads = {
  storedAnswers(syllabusId: string): Promise<Record<string, unknown>>
  systemData?(syllabusId: string): Promise<Record<string, string>>
}

export async function impactsOf<T extends { id: string; state: string; sent?: SentVersion }>(
  form: TemplateForm,
  syllabi: T[],
  reads: ImpactReads,
  word: WordDocument | null = null,
): Promise<{ syllabus: T; impact: SyllabusImpact }[]> {
  const found: { syllabus: T; impact: SyllabusImpact }[] = []
  for (const syllabus of syllabi) {
    const data = needsSystemData(form, syllabus.state) && reads.systemData !== undefined ? await reads.systemData(syllabus.id) : undefined
    found.push({ syllabus, impact: syllabusImpact(form, { state: syllabus.state, answers: await reads.storedAnswers(syllabus.id), data, sent: syllabus.sent }, word) })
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

type ImpactQueryRow = WorkSyllabusRow & {
  answers: string | null
  career_id: string
  career: string
  sent_form: string | null
  sent_word_id: string | null
  sent_word_sha: string | null
}

function storedAnswersOf(text: string | null): Record<string, unknown> {
  const decoded: unknown = text === null ? null : JSON.parse(text)
  return isRecord(decoded) ? decoded : {}
}

function sentVersionOf(row: ImpactQueryRow): SentVersion | undefined {
  const [form, id, sha256] = [row.sent_form ?? null, row.sent_word_id ?? null, row.sent_word_sha ?? null]
  if (form === null && id === null && sha256 === null) return undefined
  return { form: form === null ? null : JSON.parse(form), word: id === null && sha256 === null ? null : { id, sha256 } }
}

export async function currentWordDocument(executor: Executor): Promise<WordDocument | null> {
  const [row] = await rowsOf<{ id: string; sha256: string | null }>(
    executor,
    Prisma.sql`select archivos.archivo_id::text as id, archivos.hash_archivo as sha256
      from plantilla_silabo inner join archivos on archivos.archivo_id = plantilla_silabo.documento_archivo_id
      limit 1`,
  )
  return row ? { id: row.id, sha256: row.sha256 } : null
}

export async function impactSyllabi(executor: Executor, convocations: Prisma.Sql, lock: boolean): Promise<ImpactRow[]> {
  const rows = await rowsOf<ImpactQueryRow>(
    executor,
    Prisma.sql`select ${WORK_SYLLABUS_COLUMNS}, silabos.respuestas_silabo::text as answers, convocatoria.carrera_id::text as career_id, carrera.nombre_carrera as career,
        (envio.contenido_enviado -> 'form')::text as sent_form, envio.contenido_enviado -> 'word_document' ->> 'id' as sent_word_id,
        envio.contenido_enviado -> 'word_document' ->> 'sha256' as sent_word_sha
      from silabos
        inner join convocatorias_carreras convocatoria on convocatoria.convocatoria_carrera_id = silabos.convocatoria_carrera_id
        inner join carreras carrera on carrera.carrera_id = convocatoria.carrera_id
        left join lateral (select revision.contenido_enviado from revisiones_silabo revision
          where revision.silabo_id = silabos.silabo_id and silabos.estado_silabo in ('en_revision', 'aprobado')
          order by revision.numero_revision desc limit 1) envio on true
      where ${convocations} and ${SYLLABUS_ALIVE}
      order by silabos.silabo_id asc ${lock ? Prisma.sql`for update of silabos` : Prisma.empty}`,
  )
  return rows.map((row) => ({ ...workSyllabus(row), answers: storedAnswersOf(row.answers), careerId: row.career_id, career: row.career, sent: sentVersionOf(row) }))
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
