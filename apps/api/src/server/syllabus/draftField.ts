import { markOwnText, teacherEdits } from "../configuration/teacherText"
import { fromController } from "../auth/controllerResponse"
import type { PrismaService } from "../../prisma/prisma.service"
import { HttpFailure, Missing, modelNotFoundResponse } from "../http/failures"
import { defaultBridgeDeps } from "../auth/requireSession"
import type { BridgeDeps, AppSession } from "../auth/types"
import { isUuid } from "../academic/structure"
import { requestInput, type PhpArray, type PhpValue } from "../http/input"
import { expectsJson } from "../http/request"
import { forbidden, apiJson, validationError } from "../http/responses"
import { draftFieldSchema, lockVersionSchema } from "@silabos/shared/schemas/syllabus"
import { validateSchema } from "../http/schemaValidation"
import { uuid7 } from "../http/uuid7"
import { phpIntCast, toRuntime } from "../configuration/templateDraft"
import { profileTemplates } from "../configuration/subjectProfileFields"
import { fieldResponseNormalize, sameStructure } from "../configuration/templateRehearsal"
import { resolveVariables, teacherEditable, type TemplateField } from "../configuration/templatePresentation"
import {
  assertAnswerLimits,
  normalizeFieldDocument,
  resolveDocument,
  TemplateValidationError,
  type TemplateDefinition,
} from "../configuration/templateRuntime"
import { createTemplateStore, type TemplateStore } from "../shared/templateStore"
import { record, phpEquals, phpShape, type PhpRecord } from "../configuration/phpValues"
import { institutionToday } from "../shared/clock"
import { identificationOf, type IdentificationSource } from "./identificationCard"
import { editableState, mayEdit, type SyllabusFacts } from "./policy"
import { createDraftFieldStore } from "./draftFieldStore"
import { modelNotFound } from "../http/router"
import { MODELS } from "../http/models"
import { requireBound, type Binder } from "./boundSession"
import { fieldFingerprint } from "./teacherFields"
import { calendarDate } from "./snapshotDocuments"
import { syncFieldAnswer, type AnswersTx } from "./teacherAnswersStore"

export type DraftSyllabus = SyllabusFacts & { subjectId: string }
export type DraftFieldRecord = { id: string; templateId: string; responsible: string; content: unknown; key: string; live: boolean }
export type LockedSyllabus = { id: string; state: string; version: number; subjectId: string; started?: boolean }

export interface DraftFieldTx extends Partial<AnswersTx> {
  lockSyllabus(id: string): Promise<LockedSyllabus | null>
  templateStore: TemplateStore
  values(syllabusId: string): Promise<Map<string, unknown>>
  valueExists(syllabusId: string, fieldId: string): Promise<boolean>
  saveValue(syllabusId: string, fieldId: string, document: PhpRecord, newId: string, fingerprint: string): Promise<void>
  saveDraft(syllabusId: string, version: number, savedAt: number, state: string): Promise<void>
  saveDeliveryDate(syllabusId: string, date: string): Promise<void>
}

export interface DraftFieldStore {
  syllabus(id: string, userId: string): Promise<DraftSyllabus | null>
  field(id: string): Promise<DraftFieldRecord | null>
  transaction<T>(work: (tx: DraftFieldTx) => Promise<T>): Promise<T>
  storedValue(syllabusId: string, fieldId: string): Promise<unknown>
  identification(syllabusId: string): Promise<IdentificationSource>
}

export type DraftFieldDeps = {
  bridge: BridgeDeps
  store: DraftFieldStore
  templates: TemplateStore
  today: () => string
  now: () => number
  newId: () => string
}

export function defaultDraftFieldDeps(prisma: PrismaService): DraftFieldDeps {
  return {
    bridge: defaultBridgeDeps(),
    store: createDraftFieldStore(prisma),
    templates: createTemplateStore(prisma),
    today: institutionToday,
    now: () => Math.floor(Date.now() / 1000),
    newId: uuid7,
  }
}

const CONFLICT = "El borrador cambió en otra sesión. Recarga antes de continuar."
const EMPTY_DOCUMENT: PhpRecord = { type: "doc", content: [{ type: "paragraph" }] }

export const NOT_EDITABLE = "El expediente no está en estado editable."

export class Rejected extends Error {
  constructor(readonly response: Response) {
    super("rejected")
  }
}

export function reject(attribute: string, message: string): never {
  throw new Rejected(validationError({ [attribute]: [message] }))
}

export function isoFromSeconds(seconds: number): string {
  return new Date(seconds * 1000).toISOString().replace(/\.\d{3}Z$/, "+00:00")
}

export type DraftFieldBound = { session: AppSession; syllabus: DraftSyllabus; field: DraftFieldRecord }

export function draftFieldBinder(syllabusId: string, fieldId: string, deps: Pick<DraftFieldDeps, "store">): Binder<{ syllabus: DraftSyllabus; field: DraftFieldRecord }> {
  return async (user) => {
    const syllabus = isUuid(syllabusId) ? await deps.store.syllabus(syllabusId, user.id) : null
    if (syllabus === null) return modelNotFound(MODELS.syllabus, syllabusId)
    const field = isUuid(fieldId) ? await deps.store.field(fieldId) : null
    return field === null ? modelNotFound(MODELS.field, fieldId) : { syllabus, field }
  }
}

export function draftSyllabusBinder(syllabusId: string, deps: Pick<DraftFieldDeps, "store">): Binder<DraftSyllabus> {
  return async (user) => {
    const syllabus = isUuid(syllabusId) ? await deps.store.syllabus(syllabusId, user.id) : null
    return syllabus === null ? modelNotFound(MODELS.syllabus, syllabusId) : syllabus
  }
}

export function draftConflict(request: Request, version: number): Response {
  return expectsJson(request)
    ? apiJson({ message: CONFLICT, code: "conflicto_version_borrador", version_bloqueo_actual: version }, 409)
    : apiJson({ message: CONFLICT }, 409)
}

export async function lockedDraft(tx: DraftFieldTx, syllabusId: string, version: unknown, original: Request): Promise<LockedSyllabus> {
  const locked = await tx.lockSyllabus(syllabusId)
  if (locked === null) throw new Missing(MODELS.syllabus, syllabusId)
  if (locked.version !== phpIntCast(version)) throw new Rejected(draftConflict(original, locked.version))
  if (!editableState(locked.state, locked.started === true)) reject("syllabus", NOT_EDITABLE)
  return locked
}

function changesStored(template: unknown, stored: unknown, document: PhpRecord, definition: TemplateDefinition, content: unknown): boolean {
  try {
    return !phpEquals(fieldResponseNormalize(template, stored ?? template, definition, "value", content), document)
  } catch (error) {
    if (error instanceof TemplateValidationError) return true
    throw error
  }
}

export const FIXED_BLOCKS = "Los bloques de este campo los define la plantilla; el docente solo los responde."
export const NOT_TEACHER_FIELD = "Este campo pertenece a Coordinación o a la institución y el docente no puede cambiarlo."

export function draftDocument(field: Pick<DraftFieldRecord, "content">, profileTemplate: unknown, value: unknown, definition: TemplateDefinition): PhpRecord {
  const document = fieldResponseNormalize(profileTemplate ?? field.content, teacherEdits(profileTemplate) ? markOwnText(record(value)) : value, definition, "value", field.content)
  if (!sameStructure(normalizeFieldDocument(field.content, definition), document)) throw new TemplateValidationError({ value: [FIXED_BLOCKS] })
  assertAnswerLimits(document)
  return document
}

async function save(input: PhpArray, auth: DraftFieldBound, deps: DraftFieldDeps, tx: DraftFieldTx, original: Request): Promise<{ version: number; savedAt: number; state: string; definition: TemplateDefinition }> {
  const locked = await lockedDraft(tx, auth.syllabus.id, input.version_bloqueo, original)
  const template = await tx.templateStore.template()
  if (template === null) throw new Missing(MODELS.template)
  const definition = template.definition
  const { field } = auth
  if (field.templateId !== template.id || (!field.live && !(await tx.valueExists(locked.id, field.id)))) reject("field", "El campo no pertenece a la plantilla vigente.")
  const templates = await profileTemplates({ template, definition, store: tx.templateStore })
  const asTemplateField = { id: field.id, responsible: field.responsible } as TemplateField
  if (!teacherEditable(asTemplateField, templates)) reject("field", NOT_TEACHER_FIELD)
  const profileTemplate = templates[field.id]
  const value = input.value === undefined || input.value === null ? EMPTY_DOCUMENT : input.value
  const document = draftDocument(field, profileTemplate, value, definition)
  const notStarted = locked.state === "sin_iniciar"
  const storedValues = notStarted ? await tx.values(locked.id) : null
  const state = notStarted && storedValues !== null && changesStored(templates[field.id] ?? field.content, storedValues.get(field.id), document, definition, field.content) ? "borrador" : locked.state
  await tx.saveValue(locked.id, field.id, document, deps.newId(), fieldFingerprint(field.content))
  await syncFieldAnswer(tx, locked.id, field.key, JSON.parse(JSON.stringify(phpShape(document))))
  const version = locked.version + 1
  const savedAt = deps.now()
  await tx.saveDraft(locked.id, version, savedAt, state)
  return { version, savedAt, state, definition }
}

function documentErrors(value: PhpValue | undefined, definition: TemplateDefinition): Record<string, string[]> | null {
  if (value === undefined || value === null) return null
  try {
    normalizeFieldDocument(value, definition, "value")
    return null
  } catch (error) {
    if (error instanceof TemplateValidationError) return error.errors
    throw error
  }
}

export async function updateDraftField(request: Request, syllabusId: string, fieldId: string, deps: DraftFieldDeps): Promise<Response> {
  const bound = await requireBound(request.clone(), draftFieldBinder(syllabusId, fieldId, deps), deps.bridge)
  if (bound instanceof Response) return bound
  return updateDraftFieldFor(request, { session: bound.session, ...bound.bound }, deps)
}

export async function updateDraftFieldFor(request: Request, auth: DraftFieldBound, deps: DraftFieldDeps): Promise<Response> {
  const original = request.clone()
  if (!mayEdit(auth.session, auth.syllabus, deps.today())) return forbidden()
  const current = await deps.templates.template()
  if (current === null) return fromController(modelNotFoundResponse(MODELS.template))
  const definition = current.definition
  const input = toRuntime(await requestInput(request)) as PhpArray
  const errors = documentErrors(input.value, definition) ?? (await validateSchema(draftFieldSchema, input)).errors
  if (errors !== null) return validationError(errors)
  let saved: Awaited<ReturnType<typeof save>>
  try {
    saved = await deps.store.transaction((tx) => save(input, auth, deps, tx, original))
  } catch (error) {
    if (error instanceof Rejected) return error.response
    if (error instanceof HttpFailure) return error.response
    if (error instanceof TemplateValidationError) return validationError(error.errors)
    throw error
  }
  const stored = await deps.store.storedValue(auth.syllabus.id, auth.field.id)
  const variables = resolveVariables(saved.definition, { identification: identificationOf(await deps.store.identification(auth.syllabus.id)) })
  return apiJson({
    message: "Borrador guardado.",
    estado: saved.state,
    version_bloqueo: saved.version,
    guardado_en: isoFromSeconds(saved.savedAt),
    document: resolveDocument(normalizeFieldDocument(stored ?? auth.field.content, saved.definition), variables, saved.definition),
  })
}

export const DELIVERY_DATE_INVALID = "Elige la fecha de entrega en el calendario."

export type DeliveryDateBound = { session: AppSession; syllabus: DraftSyllabus }

export async function updateDeliveryDate(request: Request, syllabusId: string, deps: DraftFieldDeps): Promise<Response> {
  const bound = await requireBound(request.clone(), draftSyllabusBinder(syllabusId, deps), deps.bridge)
  if (bound instanceof Response) return bound
  return updateDeliveryDateFor(request, { session: bound.session, syllabus: bound.bound }, deps)
}

/** El docente elige la fecha de entrega del punto 12; se guarda con la versión del borrador. */
export async function updateDeliveryDateFor(request: Request, auth: DeliveryDateBound, deps: DraftFieldDeps): Promise<Response> {
  const original = request.clone()
  if (!mayEdit(auth.session, auth.syllabus, deps.today())) return forbidden()
  const input = (await requestInput(request)) as PhpArray
  const { errors } = await validateSchema(lockVersionSchema, input)
  if (errors !== null) return validationError(errors)
  const date = calendarDate(input.fecha_entrega)
  if (date === null) return validationError({ fecha_entrega: [DELIVERY_DATE_INVALID] })
  let saved: { version: number; savedAt: number; state: string }
  try {
    saved = await deps.store.transaction(async (tx) => {
      const locked = await lockedDraft(tx, auth.syllabus.id, input.version_bloqueo, original)
      const state = locked.state === "sin_iniciar" ? "borrador" : locked.state
      await tx.saveDeliveryDate(locked.id, date)
      const version = locked.version + 1
      const savedAt = deps.now()
      await tx.saveDraft(locked.id, version, savedAt, state)
      return { version, savedAt, state }
    })
  } catch (error) {
    if (error instanceof Rejected) return error.response
    if (error instanceof HttpFailure) return error.response
    throw error
  }
  return apiJson({ message: "Borrador guardado.", estado: saved.state, version_bloqueo: saved.version, guardado_en: isoFromSeconds(saved.savedAt), fecha_entrega: date })
}
