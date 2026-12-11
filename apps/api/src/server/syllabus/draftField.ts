import type { PrismaService } from "../../prisma/prisma.service"
import { HttpFailure, Missing } from "../http/failures"
import { defaultBridgeDeps } from "../auth/requireSession"
import type { BridgeDeps, AppSession } from "../auth/types"
import { isUuid } from "../academic/structure"
import { requestInput, type PhpArray } from "../http/input"
import { expectsJson } from "../http/request"
import { forbidden, apiJson, validationError } from "../http/responses"
import { lockVersionSchema } from "@silabos/shared/schemas/syllabus"
import { validateSchema } from "../http/schemaValidation"
import { phpIntCast } from "../configuration/templateDraft"
import { institutionToday } from "../shared/clock"
import { editableState, mayEdit, type SyllabusFacts } from "./policy"
import { createDraftFieldStore } from "./draftFieldStore"
import { modelNotFound } from "../http/router"
import { MODELS } from "../http/models"
import { requireBound, type Binder } from "./boundSession"
import { calendarDate } from "./snapshotDocuments"
import type { AnswersTx } from "./teacherAnswersStore"

export type DraftSyllabus = SyllabusFacts & { subjectId: string }
export type LockedSyllabus = { id: string; state: string; version: number; subjectId: string; started?: boolean }

export interface DraftFieldTx extends AnswersTx {
  lockSyllabus(id: string): Promise<LockedSyllabus | null>
  saveDraft(syllabusId: string, version: number, savedAt: number, state: string): Promise<void>
  saveDeliveryDate(syllabusId: string, date: string): Promise<void>
}

export interface DraftFieldStore {
  syllabus(id: string, userId: string): Promise<DraftSyllabus | null>
  transaction<T>(work: (tx: DraftFieldTx) => Promise<T>): Promise<T>
}

export type DraftFieldDeps = {
  bridge: BridgeDeps
  store: DraftFieldStore
  today: () => string
  now: () => number
}

export function defaultDraftFieldDeps(prisma: PrismaService): DraftFieldDeps {
  return {
    bridge: defaultBridgeDeps(),
    store: createDraftFieldStore(prisma),
    today: institutionToday,
    now: () => Math.floor(Date.now() / 1000),
  }
}

const CONFLICT = "El borrador cambió en otra sesión. Recarga antes de continuar."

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
