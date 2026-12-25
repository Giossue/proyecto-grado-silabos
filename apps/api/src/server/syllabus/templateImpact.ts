import { isDeepStrictEqual } from "node:util"
import { answerDocuments, formConditions, initialText, questionDocument, referencedQuestions } from "@silabos/shared/lib/formDocuments"
import { isFixedTable } from "@silabos/shared/lib/fixedTable"
import { carriedAnswers, correctedIn, formChanges, NO_FORM_CHANGES, type CorrectedOption, type FormChanges } from "@silabos/shared/lib/formChanges"
import { acceptedAnswers, answerText, isEmptyAnswer, validateAnswers, type TemplateAnswers } from "@silabos/shared/lib/templateAnswers"
import { formQuestions, templateFormSchema, usesSystemData, type FormQuestion, type TemplateForm } from "@silabos/shared/schemas/templateForm"
import { Prisma } from "../../generated/prisma/client"
import { uuidList } from "../../prisma/sql"
import { canonicalJson } from "../documents/canonicalJson"
import { isRecord } from "../configuration/phpValues"
import { evaluateConditions } from "../configuration/responseConditions"
import { resolveVariables } from "../configuration/templatePresentation"
import type { TemplateDefinition } from "../configuration/templateRuntime"
import { storedForm } from "../configuration/formTemplate"
import { loadTemplate } from "../shared/templateStore"
import { identificationSource } from "./draftFieldStore"
import { identificationOf } from "./identificationCard"
import { SYLLABUS_ALIVE, WORK_SYLLABUS_COLUMNS, workSyllabus, type WorkSyllabusRow } from "./inProgressWork"
import { RETURNED_STATES, type WorkSyllabus } from "./inProgressWorkHelpers"
import { rowsOf, type Executor } from "./teacherSyllabusQueries"

export type ImpactCounts = { in_progress: number; keep: number; lose: number; back_to_draft: number }
export type ImpactCareer = { name: string } & ImpactCounts
/** Cuántos sílabos pierden la respuesta de cada pregunta, de más a menos. */
export type LostQuestion = { name: string; syllabi: number }
/** Una opción cuyo texto cambia también en las respuestas que la eligieron. */
export type ChangedOption = { before: string; now: string; syllabi: number }
export type DraftImpact = { affected: boolean; counted: boolean; message?: string; careers: ImpactCareer[]; questions: LostQuestion[]; options: ChangedOption[] } & ImpactCounts

export const NO_IMPACT: DraftImpact = { affected: false, counted: true, in_progress: 0, keep: 0, lose: 0, back_to_draft: 0, careers: [], questions: [], options: [] }

export type WordDocument = { id: string | null; sha256: string | null }
export type SentVersion = { form: unknown; word: WordDocument | null }
export type ImpactSubject = { state: string; answers: Record<string, unknown>; data?: Record<string, string>; sent?: SentVersion }
export type SyllabusImpact = {
  affected: boolean
  lost: boolean
  lostQuestions: string[]
  backToDraft: boolean
  /** Opciones elegidas que cambian de texto porque parecían una errata: Administración lo confirma. */
  corrected: CorrectedOption[]
  /** No pierde nada, pero sus respuestas se guardan de otra forma (una opción corregida, una lista que ahora es párrafo). */
  moved: boolean
  answers: TemplateAnswers
}
export type ImpactRow = WorkSyllabus & { answers: Record<string, unknown>; careerId: string; career: string; sent?: SentVersion }

const ownValue = (answers: Record<string, unknown>, clave: string): unknown => (Object.hasOwn(answers, clave) ? answers[clave] : undefined)

const blank = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  (typeof value === "string" && value.trim() === "") ||
  (Array.isArray(value) && value.length === 0) ||
  (isRecord(value) && Object.keys(value).length === 0)

/** Con qué cambió el formulario desde que se respondió; sin el anterior, se toma tal cual. */
export const changesSince = (before: unknown, now: TemplateForm): FormChanges => (before === null || before === undefined ? NO_FORM_CHANGES : formChanges(storedForm(before), now))

const saysTheSame = (question: FormQuestion, kept: unknown, value: unknown): boolean =>
  isDeepStrictEqual(kept, value) || (question.tipo !== "tabla" && answerText(kept) === answerText(value))

/** El nombre de cada pregunta que pierde lo escrito; vacío si ni el formulario anterior la conocía. */
function lostAnswers(form: TemplateForm, stored: Record<string, unknown>, kept: TemplateAnswers, { names }: FormChanges): string[] {
  const questions = new Map(formQuestions(form).map(({ question }) => [question.clave, question]))
  return Object.entries(stored).flatMap(([clave, value]) => {
    const question = questions.get(clave)
    if (blank(value) || answerText(value) === "" || (question !== undefined && typeof value === "object" && isEmptyAnswer(question, value))) return []
    return question !== undefined && Object.hasOwn(kept, clave) && saysTheSame(question, kept[clave], value) ? [] : [question?.nombre ?? names[clave] ?? ""]
  })
}

const filledByTeacher = (question: FormQuestion, kept: TemplateAnswers): boolean =>
  !isFixedTable(question) && !(isEmptyAnswer(question, ownValue(kept, question.clave)) && initialText(question) !== null)

function missingRequired(shown: TemplateForm, kept: TemplateAnswers, data: Record<string, string>): boolean {
  const questions = formQuestions(shown).map(({ question }) => question)
  const documents = answerDocuments(shown, kept)
  const referenced = referencedQuestions(shown)
  const fields = questions.map((question) => ({ key: question.clave, document: documents.get(question.clave) ?? questionDocument(question, referenced) }))
  const { hidden } = evaluateConditions(fields, formConditions(shown), data)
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

export function syllabusImpact(form: TemplateForm, { state, answers, data = {}, sent }: ImpactSubject, word: WordDocument | null = null, changes: FormChanges = NO_FORM_CHANGES): SyllabusImpact {
  const carried = carriedAnswers(answers, changes)
  const kept = acceptedAnswers(form, carried)
  const gone = lostAnswers(form, carried, kept, changes)
  const returned = RETURNED_STATES.includes(state)
  const affected = gone.length > 0 || (returned && (sentDiffers(form, word, sent) || missingRequired(form, kept, data)))
  const moved = !affected && Object.entries(kept).some(([clave, answer]) => !isDeepStrictEqual(ownValue(answers, clave), answer))
  return { affected, lost: gone.length > 0, lostQuestions: gone.filter(Boolean), corrected: correctedIn(answers, changes), moved, backToDraft: affected && returned, answers: affected || moved ? kept : answers }
}

export type ImpactReads = {
  storedAnswers(syllabusId: string): Promise<Record<string, unknown>>
  systemData(syllabusId: string): Promise<Record<string, string>>
}

export const needsSystemData = (form: TemplateForm, state: string): boolean => RETURNED_STATES.includes(state) && usesSystemData(form)

export async function impactsOf<T extends { id: string; state: string; sent?: SentVersion }>(
  form: TemplateForm,
  syllabi: T[],
  reads: ImpactReads,
  word: WordDocument | null = null,
  changes: FormChanges = NO_FORM_CHANGES,
): Promise<{ syllabus: T; impact: SyllabusImpact }[]> {
  const found: { syllabus: T; impact: SyllabusImpact }[] = []
  for (const syllabus of syllabi) {
    const data = needsSystemData(form, syllabus.state) ? await reads.systemData(syllabus.id) : undefined
    found.push({ syllabus, impact: syllabusImpact(form, { state: syllabus.state, answers: await reads.storedAnswers(syllabus.id), data, sent: syllabus.sent }, word, changes) })
  }
  return found
}

function byteOrder(left: string, right: string): number {
  return Buffer.compare(Buffer.from(left), Buffer.from(right))
}

const emptyCounts = (): ImpactCounts => ({ in_progress: 0, keep: 0, lose: 0, back_to_draft: 0 })

export function impactSummary(rows: { career: string; impact: SyllabusImpact }[]): DraftImpact {
  const changes = ({ affected, corrected }: SyllabusImpact): boolean => affected || corrected.length > 0
  if (!rows.some(({ impact }) => changes(impact))) return NO_IMPACT
  const total = emptyCounts()
  const careers = new Map<string, ImpactCareer>()
  for (const { career, impact } of rows) {
    const row: ImpactCounts = { in_progress: 1, keep: changes(impact) ? 0 : 1, lose: impact.lost ? 1 : 0, back_to_draft: impact.backToDraft ? 1 : 0 }
    const entry = careers.get(career) ?? { name: career, ...emptyCounts() }
    for (const key of Object.keys(row) as (keyof ImpactCounts)[]) {
      total[key] += row[key]
      entry[key] += row[key]
    }
    careers.set(career, entry)
  }
  const lost = Map.groupBy(rows.flatMap(({ impact }) => [...new Set(impact.lostQuestions)]), (name) => name)
  const questions = [...lost].map(([name, found]) => ({ name, syllabi: found.length })).sort((left, right) => right.syllabi - left.syllabi || byteOrder(left.name, right.name))
  const corrected = Map.groupBy(rows.flatMap(({ impact }) => impact.corrected), ({ clave, before, now }) => JSON.stringify([clave, before, now]))
  const options = [...corrected.values()].map((found) => ({ before: found[0]!.before, now: found[0]!.now, syllabi: found.length })).sort((left, right) => right.syllabi - left.syllabi || byteOrder(left.before, right.before))
  return { affected: true, counted: true, ...total, questions, options, careers: [...careers.keys()].sort(byteOrder).map((name) => careers.get(name) as ImpactCareer) }
}

export const openConvocationsOf = (processId: string): Prisma.Sql =>
  Prisma.sql`convocatoria.convocatoria_universidad_id = ${processId}::uuid and convocatoria.estado_convocatoria_carrera = 'en_curso'`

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
    return resolveVariables(loaded, { identification: identificationOf(await identificationSource(executor, syllabusId)) })
  }
}
