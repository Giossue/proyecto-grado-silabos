import { isDeepStrictEqual } from "node:util"
import { answerDocument, questionDocument } from "@silabos/shared/lib/formDocuments"
import { answerSchemaFor, answerText, isEmptyAnswer, ownAnswer } from "@silabos/shared/lib/templateAnswers"
import { lockVersionSchema } from "@silabos/shared/schemas/syllabus"
import type { FormQuestion } from "@silabos/shared/schemas/templateForm"
import { isRecord } from "../configuration/phpValues"
import { fieldResponseNormalize } from "../configuration/fieldResponses"
import { assertAnswerLimits, TemplateValidationError, type TemplateDefinition } from "../configuration/templateRuntime"
import { HttpFailure, modelNotFoundResponse } from "../http/failures"
import { cleanJson } from "../http/input"
import { MODELS } from "../http/models"
import { apiJson, forbidden, validationError } from "../http/responses"
import { validateSchema } from "../http/schemaValidation"
import { requireBound } from "./boundSession"
import { draftSyllabusBinder, isoFromSeconds, lockedDraft, Rejected, type DraftBound, type DraftFieldDeps } from "./draftField"
import { hasRole, mayEdit, mayView, ROLE_TEACHER } from "./policy"
import { formQuestion } from "./teacherAnswersStore"

export const UNKNOWN_QUESTION = "La pregunta no existe en el formulario."
const SAVED = "Borrador guardado."
const ONLY_ANSWERS: TemplateDefinition = { document: {}, variables: {}, blocks: {}, response_policy: "protected" }

type SavedAnswer = { valor: unknown; state: string; version: number; savedAt: number }

async function jsonInput(request: Request): Promise<Record<string, unknown>> {
  try {
    const decoded = cleanJson(JSON.parse(await request.text()))
    return isRecord(decoded) ? decoded : {}
  } catch {
    return {}
  }
}

const LONG_ANSWER = 200

/** Una respuesta larga queda en menos de la mitad: pudo borrarse sin querer. */
const erases = (before: unknown, now: unknown): boolean => {
  const written = answerText(before).length
  return written >= LONG_ANSWER && answerText(now).length < written / 2
}

const answerBody = (question: FormQuestion) => lockVersionSchema.extend({ valor: answerSchemaFor(question) })

export function answerErrors(question: FormQuestion, valor: unknown): Record<string, string[]> | null {
  const asked = { ...question, obligatoria: true }
  try {
    assertAnswerLimits(fieldResponseNormalize(questionDocument(asked), answerDocument(asked, valor), ONLY_ANSWERS))
    return null
  } catch (error) {
    if (error instanceof TemplateValidationError) return { valor: Object.values(error.errors).flat() }
    throw error
  }
}

export async function teacherAnswers(request: Request, syllabusId: string, deps: DraftFieldDeps): Promise<Response> {
  const bound = await requireBound(request, draftSyllabusBinder(syllabusId, deps), deps.bridge)
  if (bound instanceof Response) return bound
  return teacherAnswersFor({ session: bound.session, syllabus: bound.bound }, deps)
}

export async function teacherAnswersFor(auth: DraftBound, deps: DraftFieldDeps): Promise<Response> {
  if (!hasRole(auth.session, ROLE_TEACHER) || !mayView(auth.session, auth.syllabus)) return forbidden()
  const read = await deps.store.transaction(async (tx) => ({ formulario: await tx.templateForm(), respuestas: await tx.storedAnswers(auth.syllabus.id) }))
  return read.formulario === null ? modelNotFoundResponse(MODELS.template) : apiJson(read)
}

export async function saveTeacherAnswer(request: Request, syllabusId: string, clave: string, deps: DraftFieldDeps): Promise<Response> {
  const bound = await requireBound(request.clone(), draftSyllabusBinder(syllabusId, deps), deps.bridge)
  if (bound instanceof Response) return bound
  return saveTeacherAnswerFor(request, { session: bound.session, syllabus: bound.bound }, clave, deps)
}

export async function saveTeacherAnswerFor(request: Request, auth: DraftBound, clave: string, deps: DraftFieldDeps): Promise<Response> {
  const original = request.clone()
  if (!mayEdit(auth.session, auth.syllabus, deps.today())) return forbidden()
  const input = await jsonInput(request)
  let saved: SavedAnswer
  try {
    saved = await deps.store.transaction(async (tx) => {
      const question = formQuestion(await tx.templateForm(), clave)
      if (question === null) throw new Rejected(apiJson({ message: UNKNOWN_QUESTION }, 404))
      const { errors } = await validateSchema(answerBody(question), input)
      const rejected = errors ?? answerErrors(question, input.valor)
      if (rejected !== null) throw new Rejected(validationError(rejected))
      const locked = await lockedDraft(tx, auth.syllabus.id, input.version_bloqueo, original)
      const valor = isEmptyAnswer(question, input.valor) ? undefined : ownAnswer(question, input.valor)
      const stored = await tx.storedAnswers(locked.id)
      const changed = !isDeepStrictEqual(Object.hasOwn(stored, clave) ? stored[clave] : undefined, valor)
      const state = locked.state === "sin_iniciar" && changed ? "borrador" : locked.state
      const savedAt = deps.now()
      if (changed) await tx.keepProgress(locked.id, savedAt, auth.session.user.id, erases(stored[clave], valor))
      await tx.saveAnswer(locked.id, clave, valor)
      const version = locked.version + 1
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
