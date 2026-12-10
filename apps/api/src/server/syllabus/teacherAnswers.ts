import { isDeepStrictEqual } from "node:util"
import { answerSchemaFor, isEmptyAnswer } from "@silabos/shared/lib/templateAnswers"
import { lockVersionSchema } from "@silabos/shared/schemas/syllabus"
import type { FormQuestion } from "@silabos/shared/schemas/templateForm"
import { isRecord } from "../configuration/phpValues"
import { HttpFailure, modelNotFoundResponse } from "../http/failures"
import { MODELS } from "../http/models"
import { apiJson, forbidden, validationError } from "../http/responses"
import { validateSchema } from "../http/schemaValidation"
import { requireBound } from "./boundSession"
import { draftSyllabusBinder, isoFromSeconds, lockedDraft, Rejected, type DeliveryDateBound, type DraftFieldDeps, type DraftFieldTx } from "./draftField"
import { mayEdit, mayView } from "./policy"
import { formQuestion, type AnswersTx } from "./teacherAnswersStore"

export const UNKNOWN_QUESTION = "La pregunta no existe en el formulario."
const SAVED = "Borrador guardado."

type SavedAnswer = { valor: unknown; state: string; version: number; savedAt: number }

function withAnswers(tx: DraftFieldTx): DraftFieldTx & AnswersTx {
  if (tx.templateForm !== undefined && tx.storedAnswers !== undefined && tx.saveAnswer !== undefined) return tx as DraftFieldTx & AnswersTx
  throw new Error("La transacción del borrador no lee ni guarda respuestas.")
}

async function jsonInput(request: Request): Promise<Record<string, unknown>> {
  try {
    const decoded: unknown = JSON.parse(await request.text())
    return isRecord(decoded) ? decoded : {}
  } catch {
    return {}
  }
}

const answerBody = (question: FormQuestion) => lockVersionSchema.extend({ valor: answerSchemaFor(question) })

export async function teacherAnswers(request: Request, syllabusId: string, deps: DraftFieldDeps): Promise<Response> {
  const bound = await requireBound(request, draftSyllabusBinder(syllabusId, deps), deps.bridge)
  if (bound instanceof Response) return bound
  return teacherAnswersFor({ session: bound.session, syllabus: bound.bound }, deps)
}

export async function teacherAnswersFor(auth: DeliveryDateBound, deps: DraftFieldDeps): Promise<Response> {
  if (!mayView(auth.session, auth.syllabus)) return forbidden()
  const read = await deps.store.transaction(async (tx) => {
    const answers = withAnswers(tx)
    return { formulario: await answers.templateForm(), respuestas: await answers.storedAnswers(auth.syllabus.id) }
  })
  return read.formulario === null ? modelNotFoundResponse(MODELS.template) : apiJson(read)
}

export async function saveTeacherAnswer(request: Request, syllabusId: string, clave: string, deps: DraftFieldDeps): Promise<Response> {
  const bound = await requireBound(request.clone(), draftSyllabusBinder(syllabusId, deps), deps.bridge)
  if (bound instanceof Response) return bound
  return saveTeacherAnswerFor(request, { session: bound.session, syllabus: bound.bound }, clave, deps)
}

export async function saveTeacherAnswerFor(request: Request, auth: DeliveryDateBound, clave: string, deps: DraftFieldDeps): Promise<Response> {
  const original = request.clone()
  if (!mayEdit(auth.session, auth.syllabus, deps.today())) return forbidden()
  const input = await jsonInput(request)
  let saved: SavedAnswer
  try {
    saved = await deps.store.transaction(async (tx) => {
      const answers = withAnswers(tx)
      const question = formQuestion(await answers.templateForm(), clave)
      if (question === null) throw new Rejected(apiJson({ message: UNKNOWN_QUESTION }, 404))
      const { errors } = await validateSchema(answerBody(question), input)
      if (errors !== null) throw new Rejected(validationError(errors))
      const locked = await lockedDraft(tx, auth.syllabus.id, input.version_bloqueo, original)
      const valor = isEmptyAnswer(question, input.valor) ? undefined : input.valor
      const stored = await answers.storedAnswers(locked.id)
      const changed = !isDeepStrictEqual(Object.hasOwn(stored, clave) ? stored[clave] : undefined, valor)
      const state = locked.state === "sin_iniciar" && changed ? "borrador" : locked.state
      await answers.saveAnswer(locked.id, clave, valor)
      const version = locked.version + 1
      const savedAt = deps.now()
      await tx.saveDraft(locked.id, version, savedAt, state)
      return { valor, state, version, savedAt }
    })
  } catch (error) {
    if (error instanceof Rejected) return error.response
    if (error instanceof HttpFailure) return error.response
    throw error
  }
  return apiJson({ message: SAVED, clave, valor: saved.valor ?? null, estado: saved.state, version_bloqueo: saved.version, guardado_en: isoFromSeconds(saved.savedAt) })
}
