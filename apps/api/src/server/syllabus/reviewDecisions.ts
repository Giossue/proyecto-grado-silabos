import { HttpFailure, Missing, reportedServerError } from "../http/failures"

export { Missing }
import type { PrismaService } from "../../prisma/prisma.service"
import { defaultBridgeDeps } from "../auth/requireSession"
import type { BridgeDeps, AppSession } from "../auth/types"
import { isUuid } from "../academic/structure"
import { requestInput, type PhpArray } from "../http/input"
import { forbidden, apiJson, validationError } from "../http/responses"
import { changeRequestSchema, type CorrectionCommentInput } from "@silabos/shared/schemas/syllabus"
import { correctionCommentsText, type CorrectionComment } from "@silabos/shared/lib/correctionComments"
import { anchoredComments } from "./reviewComments"
import { validateSchema } from "../http/schemaValidation"
import { scheduleWorkflowNotification, type NotificationScope } from "../notifications/store"
import { CORRECTION_AFTER_DEADLINE, correctionBlock, deadlinePassed, decisionBlock, hasRole, mayReview, ROLE_COORDINATOR, type Reviewer } from "./policy"
import { institutionToday } from "../shared/clock"
import type { ReviewDetailStore, ReviewRevision } from "./reviewDetails"
import { GenerationRejected } from "./inProgressWorkHelpers"
import type { DetailSyllabus } from "./syllabusDetail"
import { createReviewDecisionDeps } from "./reviewDecisionStore"
import { modelNotFound } from "../http/router"
import { MODELS } from "../http/models"
import { requireBound, type Binder } from "./boundSession"

export type DecisionSyllabus = { id: string; state: string; version: number; convocationId: string; parallelId: string }
export type DecisionRevision = { id: string; number: number; correctionRequested: boolean }

export interface ReviewDecisionTx {
  notifications: NotificationScope
  teachersFor(syllabusId: string): Promise<string[]>
  lockedDecisionBlock(syllabusId: string, reviewer?: Reviewer): Promise<string | null>
  decisionBlock(syllabusId: string): Promise<string | null>
  dueOn(syllabusId: string): Promise<string | null>
  returnToDraft(syllabusId: string): Promise<void>
  lockSyllabus(id: string): Promise<DecisionSyllabus | null>
  latestRevisionId(syllabusId: string): Promise<string | null>
  lockRevision(id: string): Promise<DecisionRevision | null>
  revisionStage(id: string): Promise<string | null>
  requestCorrection(revisionId: string, justification: string, stage: string, actorId: string, now: number, comments?: CorrectionComment[] | null): Promise<void>
  markCorrectionRequested(syllabusId: string, version: number, now: number): Promise<void>
}

export type ReviewDecisionDeps = {
  bridge: BridgeDeps
  store: Pick<ReviewDetailStore, "revision" | "syllabus" | "snapshot">
  editableFields(syllabus: DetailSyllabus): Promise<ReadonlySet<string>>
  now: () => number
  today?: () => string
  transaction<T>(work: (tx: ReviewDecisionTx) => Promise<T>): Promise<T>
}

export function defaultReviewDecisionDeps(prisma: PrismaService): ReviewDecisionDeps {
  return { bridge: defaultBridgeDeps(), ...createReviewDecisionDeps(prisma) }
}

export class Rejected extends Error {
  constructor(readonly response: Response) {
    super("rejected")
  }
}

const COORDINATION = "coordinacion"
const UNAVAILABLE = "La revisión dejó de estar disponible para solicitar corrección."

export function decisionRevisionBinder(revisionId: string, deps: Pick<ReviewDecisionDeps, "store">): Binder<{ revision: ReviewRevision; syllabus: DetailSyllabus }> {
  return async (user) => {
    const revision = isUuid(revisionId) ? await deps.store.revision(revisionId) : null
    const syllabus = revision === null ? null : await deps.store.syllabus(revision.syllabusId, user.id)
    return revision === null || syllabus === null ? modelNotFound(MODELS.revision, revisionId) : { revision, syllabus }
  }
}

export type DecisionBound = { session: AppSession; revision: ReviewRevision; syllabus: DetailSyllabus }

async function bindRevision(request: Request, revisionId: string, deps: ReviewDecisionDeps): Promise<DecisionBound | Response> {
  const bound = await requireBound(request, decisionRevisionBinder(revisionId, deps), deps.bridge)
  if (bound instanceof Response) return bound
  return { session: bound.session, ...bound.bound }
}

export function blockedDecision(block: string): Response {
  return apiJson({ message: block }, 403)
}

export async function settle(original: Request, deps: { bridge: BridgeDeps }, work: () => Promise<Response>): Promise<Response> {
  try {
    return await work()
  } catch (error) {
    if (error instanceof Rejected) return error.response
    if (error instanceof GenerationRejected) return validationError(error.errors)
    if (error instanceof HttpFailure) return error.response
    return reportedServerError(error)
  }
}

function rejectRevision(message: string): never {
  throw new Rejected(validationError({ revision: [message] }))
}

export async function rejectLateCorrection(tx: Pick<ReviewDecisionTx, "dueOn">, syllabusId: string, today: string): Promise<void> {
  const dueOn = await tx.dueOn(syllabusId)
  if (dueOn !== null && deadlinePassed({ dueOn }, today)) rejectRevision(CORRECTION_AFTER_DEADLINE)
}

export async function requestCorrection(request: Request, revisionId: string, deps: ReviewDecisionDeps): Promise<Response> {
  const bound = await bindRevision(request, revisionId, deps)
  if (bound instanceof Response) return bound
  return requestCorrectionFor(request, bound, deps)
}

export async function requestCorrectionFor(request: Request, { session, revision, syllabus }: DecisionBound, deps: ReviewDecisionDeps): Promise<Response> {
  const original = request.clone()
  if (!hasRole(session, ROLE_COORDINATOR) || !mayReview(session, syllabus)) return forbidden()
  const today = (deps.today ?? institutionToday)()
  const block = correctionBlock(syllabus, today)
  if (block !== null) return blockedDecision(block)
  const input: PhpArray = await requestInput(request)
  const { errors } = await validateSchema(changeRequestSchema, input)
  if (errors !== null) return validationError(errors)
  const note = typeof input.justification === "string" && input.justification.trim() !== "" ? input.justification : null
  const inputs = Object.values(typeof input.comments === "object" && input.comments !== null ? input.comments : {}) as CorrectionCommentInput[]
  let comments: CorrectionComment[] = []
  if (inputs.length > 0) {
    const anchored = anchoredComments(await deps.store.snapshot(revision.id), inputs, await deps.editableFields(syllabus))
    if (!Array.isArray(anchored)) return validationError(anchored)
    comments = anchored
  }
  const justification = note ?? correctionCommentsText(comments)
  return settle(original, deps, async () => {
    await deps.transaction(async (tx) => {
      const lockedBlock = await tx.lockedDecisionBlock(revision.syllabusId, session.activeRole)
      const locked = await tx.lockSyllabus(revision.syllabusId)
      if (locked === null) throw new Missing(MODELS.syllabus, revision.syllabusId)
      if (locked.state !== "en_revision" || (await tx.latestRevisionId(locked.id)) !== revision.id) rejectRevision(UNAVAILABLE)
      if (lockedBlock !== null) rejectRevision(lockedBlock)
      await rejectLateCorrection(tx, locked.id, today)
      const current = await tx.lockRevision(revision.id)
      if (current === null) throw new Missing(MODELS.revision, revision.id)
      if (current.correctionRequested) rejectRevision("Esta revisión ya tiene una solicitud de corrección.")
      if ((await tx.revisionStage(revision.id)) !== COORDINATION) rejectRevision("La revisión está a cargo de otro revisor en esta etapa.")
      const now = deps.now()
      await tx.requestCorrection(
        revision.id,
        justification,
        COORDINATION,
        session.user.id,
        now,
        comments.length > 0 ? comments : null,
      )
      await tx.markCorrectionRequested(locked.id, locked.version + 1, now)
      await scheduleWorkflowNotification(tx.notifications, {
        syllabusId: locked.id,
        eventType: "silabo.correccion_solicitada",
        deduplicationKey: `silabo.correccion_solicitada:${revision.id}`,
        correctionAuthor: "Coordinación",
        recipientIds: await tx.teachersFor(locked.id),
      })
    })
    return apiJson({ message: "Corrección solicitada." })
  })
}


export function decisionSyllabusBinder(syllabusId: string, deps: Pick<ReviewDecisionDeps, "store">): Binder<DetailSyllabus> {
  return async (user) => {
    const syllabus = isUuid(syllabusId) ? await deps.store.syllabus(syllabusId, user.id) : null
    return syllabus === null ? modelNotFound(MODELS.syllabus, syllabusId) : syllabus
  }
}

export async function returnSyllabusToDraft(request: Request, syllabusId: string, deps: ReviewDecisionDeps): Promise<Response> {
  const bound = await requireBound(request, decisionSyllabusBinder(syllabusId, deps), deps.bridge)
  if (bound instanceof Response) return bound
  return returnSyllabusToDraftFor(request, bound.session, bound.bound, deps)
}

/** Devuelve al docente un sílabo aprobado, con sus respuestas y su historial. */
export async function returnSyllabusToDraftFor(request: Request, session: AppSession, syllabus: DetailSyllabus, deps: ReviewDecisionDeps): Promise<Response> {
  const original = request.clone()
  if (syllabus.state !== "aprobado" || !hasRole(session, ROLE_COORDINATOR) || !mayReview(session, syllabus)) return forbidden()
  const block = decisionBlock(syllabus)
  if (block !== null) return blockedDecision(block)
  const reject = (message: string): never => {
    throw new Rejected(validationError({ syllabus: [message] }))
  }
  return settle(original, deps, async () => {
    await deps.transaction(async (tx) => {
      const current = await tx.lockedDecisionBlock(syllabus.id, session.activeRole)
      const locked = await tx.lockSyllabus(syllabus.id)
      if (locked === null) throw new Missing(MODELS.syllabus, syllabus.id)
      if (locked.state !== "aprobado") reject("Solo se devuelve a borrador un sílabo aprobado.")
      if (current !== null) reject(current)
      await tx.returnToDraft(locked.id)
    })
    return apiJson({ message: "Sílabo devuelto a borrador." })
  })
}
