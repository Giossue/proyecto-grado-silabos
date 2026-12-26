import type { PrismaService } from "../../prisma/prisma.service"
import { Missing } from "../http/failures"
import { defaultBridgeDeps } from "../auth/requireSession"
import type { BridgeDeps, AppSession } from "../auth/types"
import { isUuid } from "../academic/structure"
import { expectsJson } from "../http/request"
import { apiJson, forbidden, validationError } from "../http/responses"
import { phpIntCast } from "../configuration/templateDraft"
import { institutionToday } from "../shared/clock"
import { editableState, type SyllabusFacts } from "./policy"
import { createDraftFieldStore } from "./draftFieldStore"
import { modelNotFound } from "../http/router"
import { MODELS } from "../http/models"
import type { Binder } from "./boundSession"
import type { AnswersTx } from "./teacherAnswersStore"

export type DraftSyllabus = SyllabusFacts & { subjectId: string }
export type LockedSyllabus = { id: string; state: string; version: number; subjectId: string; started?: boolean }

export interface DraftFieldTx extends AnswersTx {
  /** Por qué el proceso ya no admite cambios, con el proceso retenido hasta terminar. */
  processBlock?(id: string): Promise<string | null>
  lockSyllabus(id: string): Promise<LockedSyllabus | null>
  saveDraft(syllabusId: string, version: number, savedAt: number, state: string): Promise<void>
  /** Guarda cómo estaba el sílabo: una vez por hora de trabajo, o siempre si se va a borrar una respuesta larga. */
  keepProgress(syllabusId: string, now: number, person: string, erasing: boolean): Promise<void>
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

const CONFLICT = "El borrador cambió en otra sesión. Recargue antes de continuar."

export const NOT_EDITABLE = "El sílabo no se puede editar en su estado actual."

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
  if (((await tx.processBlock?.(syllabusId)) ?? null) !== null) throw new Rejected(forbidden())
  const locked = await tx.lockSyllabus(syllabusId)
  if (locked === null) throw new Missing(MODELS.syllabus, syllabusId)
  if (locked.version !== phpIntCast(version)) throw new Rejected(draftConflict(original, locked.version))
  if (!editableState(locked.state, locked.started === true)) reject("syllabus", NOT_EDITABLE)
  return locked
}

export type DraftBound = { session: AppSession; syllabus: DraftSyllabus }
