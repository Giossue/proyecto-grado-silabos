import { CAMPUS_FIELD, COREQUISITES_FIELD, FORMATION_FIELD } from "@silabos/shared/lib/teacherFormation"
import { answerSchemaFor, type TemplateAnswers } from "@silabos/shared/lib/templateAnswers"
import { formQuestions, type TemplateForm } from "@silabos/shared/schemas/templateForm"
import { Prisma } from "../../generated/prisma/client"
import { list, phpTrim, record, type PhpRecord } from "../configuration/phpValues"
import { isDocument, plainText, type TemplateDefinition } from "../configuration/templateRuntime"
import { authoredBySql, SYLLABUS_EXISTS } from "./syllabusSql"
import { rowsOf, type Executor } from "./teacherSyllabusQueries"

export { CAMPUS_FIELD, COREQUISITES_FIELD, FORMATION_FIELD }

// The formation is written by the teacher in each syllabus; the corequisites belong to each subject.
const NOT_CARRIED: string[] = [COREQUISITES_FIELD, FORMATION_FIELD]

const TEXT_ONLY: TemplateDefinition = { document: {}, variables: {}, blocks: {} }

export function documentText(value: unknown): string {
  return isDocument(value) ? phpTrim(plainText(value, TEXT_ONLY)) : ""
}

export function joinedDocuments(documents: unknown[]): PhpRecord | null {
  const seen: string[] = []
  const content: unknown[] = []
  for (const document of documents) {
    const text = documentText(document)
    if (text === "" || seen.includes(text)) continue
    if (seen.length > 0) content.push({ type: "paragraph" })
    seen.push(text)
    content.push(...list(record(document).content))
  }
  return seen.length === 0 ? null : { type: "doc", content }
}

async function lastWritten(executor: Executor, syllabusId: string, key: string, teacherId: string): Promise<unknown> {
  const [row] = await rowsOf<{ value: string }>(
    executor,
    Prisma.sql`select (silabos.respuestas_silabo -> ${key}::text)::text as value from silabos
      where silabos.respuestas_silabo -> ${key}::text is not null and silabos.silabo_id <> ${syllabusId}::uuid and ${authoredBySql(teacherId)} and ${SYLLABUS_EXISTS}
      order by silabos.guardado_en desc nulls last, silabos.silabo_id desc limit 1`,
  )
  return row === undefined ? null : JSON.parse(row.value)
}

export async function withCarriedAnswers(executor: Executor, syllabusId: string, form: TemplateForm, held: TemplateAnswers): Promise<TemplateAnswers> {
  const questions = formQuestions(form).filter(({ question }) => question.tipo === "parrafo" && !NOT_CARRIED.includes(question.clave) && !Object.hasOwn(held, question.clave))
  if (questions.length === 0) return held
  const teachers = await rowsOf<{ id: string }>(
    executor,
    Prisma.sql`select docentes_vigentes_silabo.usuario_id::text as id from docentes_vigentes_silabo
      where docentes_vigentes_silabo.silabo_id = ${syllabusId}::uuid order by docentes_vigentes_silabo.usuario_id`,
  )
  const answers: TemplateAnswers = { ...held }
  for (const { question } of questions) {
    const written: unknown[] = []
    for (const teacher of teachers) {
      const answer = await lastWritten(executor, syllabusId, question.clave, teacher.id)
      if (answerSchemaFor(question).safeParse(answer).success) written.push(answer)
    }
    const carried = joinedDocuments(written)
    if (carried !== null) answers[question.clave] = carried
  }
  return answers
}
