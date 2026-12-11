import { answerDocuments } from "@silabos/shared/lib/formDocuments"
import { formQuestions, type FormQuestion } from "@silabos/shared/schemas/templateForm"
import { Prisma } from "../../generated/prisma/client"
import { jsonbValue } from "../../prisma/sql"
import { storedForm } from "../configuration/formTemplate"
import { isRecord } from "../configuration/phpValues"
import { rowsOf, type Executor } from "./teacherSyllabusQueries"

export interface AnswersTx {
  templateForm(): Promise<unknown>
  storedAnswers(syllabusId: string): Promise<Record<string, unknown>>
  saveAnswer(syllabusId: string, clave: string, value: unknown): Promise<void>
  saveAnswers(syllabusId: string, answers: Record<string, unknown>): Promise<void>
}

export type StoredAnswers = Pick<AnswersTx, "templateForm" | "storedAnswers">

export function answersTxOn(executor: Executor): AnswersTx {
  return {
    async templateForm() {
      const [row] = await rowsOf<{ form: string }>(executor, Prisma.sql`select formulario_plantilla::text as form from plantilla_silabo limit 1`)
      return row === undefined ? null : JSON.parse(row.form)
    },
    async storedAnswers(syllabusId) {
      const [row] = await rowsOf<{ answers: string }>(
        executor,
        Prisma.sql`select silabos.respuestas_silabo::text as answers from silabos where silabos.silabo_id = ${syllabusId}::uuid limit 1`,
      )
      const answers: unknown = row === undefined ? null : JSON.parse(row.answers)
      return isRecord(answers) ? answers : {}
    },
    async saveAnswer(syllabusId, clave, value) {
      if (value === undefined) {
        await executor.$executeRaw`update silabos set respuestas_silabo = respuestas_silabo - ${clave}::text where silabos.silabo_id = ${syllabusId}::uuid`
        return
      }
      await executor.$executeRaw`update silabos set respuestas_silabo = jsonb_set(respuestas_silabo, array[${clave}::text], ${jsonbValue(JSON.stringify(value))})
        where silabos.silabo_id = ${syllabusId}::uuid`
    },
    async saveAnswers(syllabusId, answers) {
      await executor.$executeRaw`update silabos set respuestas_silabo = ${jsonbValue(JSON.stringify(answers))} where silabos.silabo_id = ${syllabusId}::uuid`
    },
  }
}

export function formQuestion(form: unknown, clave: string): FormQuestion | null {
  return formQuestions(storedForm(form)).find(({ question }) => question.clave === clave)?.question ?? null
}

export async function answeredDocuments(stored: StoredAnswers, syllabusId: string): Promise<Map<string, unknown>> {
  return answerDocuments(storedForm(await stored.templateForm()), await stored.storedAnswers(syllabusId))
}
