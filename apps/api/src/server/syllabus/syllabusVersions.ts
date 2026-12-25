import { isDeepStrictEqual } from "node:util"
import { answerDocument, referencedQuestions } from "@silabos/shared/lib/formDocuments"
import { acceptedAnswers, type TemplateAnswers } from "@silabos/shared/lib/templateAnswers"
import { restoreVersionSchema } from "@silabos/shared/schemas/syllabus"
import type { TemplateForm } from "@silabos/shared/schemas/templateForm"
import type { PrismaService } from "../../prisma/prisma.service"
import { isUuid } from "../academic/structure"
import type { AppSession } from "../auth/types"
import { storedForm } from "../configuration/formTemplate"
import { phpShape } from "../configuration/phpValues"
import { phpIntCast, toRuntime } from "../configuration/templateDraft"
import { Missing, modelNotFoundResponse } from "../http/failures"
import { requestInput, type PhpArray } from "../http/input"
import { MODELS } from "../http/models"
import { apiJson, forbidden, validationError } from "../http/responses"
import { validateSchema } from "../http/schemaValidation"
import { isoFromSeconds, NOT_EDITABLE } from "./draftField"
import { broughtAnswers, conflict, defaultDraftStartDeps, formOf, payloadWithin, Rejected, run, type DraftStartDeps } from "./draftStart"
import { editableState, hasRole, isCurrentTeacher, mayEdit, ROLE_TEACHER } from "./policy"
import type { DetailSyllabus } from "./syllabusDetail"
import { versionQueriesOn, type StoredVersion, type VersionQueries, type VersionRow } from "./syllabusVersionStore"
import { answersTxOn, type StoredAnswers } from "./teacherAnswersStore"
import { changesSince } from "./templateImpact"

export type SyllabusVersionDeps = DraftStartDeps & { versions: VersionQueries; current: StoredAnswers }

export function defaultSyllabusVersionDeps(prisma: PrismaService): SyllabusVersionDeps {
  return { ...defaultDraftStartDeps(prisma), versions: versionQueriesOn(prisma), current: answersTxOn(prisma) }
}

type Today = { form: TemplateForm; answers: TemplateAnswers }

export const versionItem = ({ id, savedAt, reason, subject, parallel, period }: VersionRow) => ({ id, saved_at: isoFromSeconds(savedAt), reason, subject, parallel, period })

/** Lo escrito en esa versión, pregunta por pregunta: con qué pregunta de hoy se corresponde y si ya dice lo mismo. */
function versionDetail(version: StoredVersion, today: Today | null) {
  const form = storedForm(version.form)
  const written = acceptedAnswers(form, version.answers)
  const referenced = referencedQuestions(form)
  const usable = today === null ? {} : broughtAnswers(today.form, version)
  const renamed = new Map(today === null ? [] : Object.entries(changesSince(version.form, today.form).keys).map(([now, before]) => [before, now]))
  return {
    ...versionItem(version),
    sections: form.secciones.flatMap((section) => {
      const answers = section.preguntas.flatMap((question) => {
        if (!Object.hasOwn(written, question.clave)) return []
        const now = renamed.get(question.clave) ?? question.clave
        const fits = Object.hasOwn(usable, now)
        return [{ key: question.clave, label: question.nombre, document: answerDocument(question, written[question.clave], referenced), question: fits ? now : null, same: fits && isDeepStrictEqual(usable[now], today?.answers[now]) }]
      })
      return answers.length === 0 ? [] : [{ title: section.titulo, answers }]
    }),
  }
}

const missingVersion = (id: string): Response => modelNotFoundResponse(MODELS.syllabusVersion, id)

export async function syllabusVersionsFor(session: AppSession, syllabus: DetailSyllabus, deps: SyllabusVersionDeps): Promise<Response> {
  if (!isCurrentTeacher(session, syllabus)) return forbidden()
  return apiJson({ versions: (await deps.versions.versions(syllabus.id, session.user.id)).map(versionItem) })
}

export async function syllabusVersionFor(session: AppSession, syllabus: DetailSyllabus, versionId: string, deps: SyllabusVersionDeps): Promise<Response> {
  if (!isCurrentTeacher(session, syllabus)) return forbidden()
  const version = isUuid(versionId) ? await deps.versions.version(versionId, syllabus.id, session.user.id) : null
  if (version === null) return missingVersion(versionId)
  const today = { form: storedForm(await deps.current.templateForm()), answers: await deps.current.storedAnswers(syllabus.id) }
  return apiJson(phpShape({ version: versionDetail(version, today) }))
}

/** Lo que escribió en un paralelo que ya no está a su cargo: solo para consultar. */
export async function keptVersionFor(session: AppSession, versionId: string, deps: SyllabusVersionDeps): Promise<Response> {
  if (!hasRole(session, ROLE_TEACHER)) return forbidden()
  const version = isUuid(versionId) ? await deps.versions.keptVersion(versionId, session.user.id) : null
  return version === null ? missingVersion(versionId) : apiJson(phpShape({ version: versionDetail(version, null) }))
}

const NOT_USABLE = "Esa respuesta ya no cabe en el formulario actual"

/** Devuelve lo que esa versión tenía escrito; las respuestas que entonces estaban en blanco quedan como hoy. */
export async function restoreVersionFor(request: Request, { session, syllabus }: { session: AppSession; syllabus: DetailSyllabus }, versionId: string, deps: SyllabusVersionDeps): Promise<Response> {
  const original = request.clone()
  if (!mayEdit(session, syllabus, deps.today())) return forbidden()
  const input = toRuntime(await requestInput(request)) as PhpArray
  const { errors } = await validateSchema(restoreVersionSchema, input)
  if (errors !== null) return validationError(errors)
  const question = typeof input.pregunta === "string" ? input.pregunta : null
  return run(original, async () => {
    const payload = await deps.transaction(async (tx) => {
      const locked = await tx.lockSyllabus(syllabus.id)
      if (locked === null) throw new Missing(MODELS.syllabus, syllabus.id)
      if (locked.version !== phpIntCast(input.version_bloqueo)) throw new Rejected(conflict(original, locked.version))
      if (!editableState(locked.state, locked.started === true)) throw new Rejected(validationError({ syllabus: [NOT_EDITABLE] }))
      const version = isUuid(versionId) ? await tx.version(versionId, locked.id, session.user.id) : null
      if (version === null) throw new Missing(MODELS.syllabusVersion, versionId)
      const recovered = broughtAnswers(await formOf(tx), version)
      if (question !== null && !Object.hasOwn(recovered, question)) throw new Rejected(validationError({ pregunta: [NOT_USABLE] }))
      const now = deps.now()
      const current = await tx.storedAnswers(locked.id)
      await tx.keepVersion(locked.id, "recuperacion", now, session.user.id)
      await tx.saveAnswers(locked.id, { ...current, ...(question === null ? recovered : { [question]: recovered[question] }) })
      await tx.copied(locked.id, locked.version + 1, now, locked.state === "correccion_solicitada" ? locked.state : "borrador")
      return payloadWithin(tx, request, session, locked.id, deps)
    })
    return apiJson(phpShape({ message: question === null ? "Contenido recuperado." : "Respuesta recuperada.", syllabus: payload }))
  })
}
