import { requireSession } from "../auth/requireSession"
import type { BridgeDeps, AppSession } from "../auth/types"
import { isUuid } from "../academic/structure"
import { requestInput, type PhpArray } from "../http/input"
import { forbidden, apiJson, validationError } from "../http/responses"
import { validateSchema } from "../http/schemaValidation"
import { LIBRARY_COMMENT_REASONS, libraryCommentSchema, OTHER_REASON } from "@silabos/shared/schemas/library"
import { signatureSchema } from "@silabos/shared/schemas/signature"
import { list, record } from "../configuration/phpValues"
import { bookPart, bookReasons, libraryBooks } from "@silabos/shared/lib/libraryBooks"
import { correctionCommentsText, type CorrectionComment } from "@silabos/shared/lib/correctionComments"
import { scheduleWorkflowNotification, type NotificationScope } from "../notifications/store"
import { requestExport, type ExportRequestTx } from "../documents/syllabusExport"
import { uuid7 } from "../http/uuid7"
import { SignatureRejected, type SignatureSettings } from "../signatures/cmsVerifier"
import { decisionSignatureFrom } from "../signatures/decisionSignature"
import { signDecision, type SignatureTx, type Verifier } from "../signatures/signDecision"
import { correctionBlock, decisionBlock, hasRole, mayReview, ROLE_LIBRARIAN, type Reviewer } from "../syllabus/policy"
import { institutionToday } from "../shared/clock"
import { signingDateError } from "../syllabus/signingDate"
import { calendarDate } from "../syllabus/snapshotDocuments"
import { blockedDecision, Missing, Rejected, rejectLateCorrection, settle, type DecisionRevision, type DecisionSyllabus } from "../syllabus/reviewDecisions"
import type { ReviewDetailStore, ReviewRevision } from "../syllabus/reviewDetails"
import type { DetailSyllabus } from "../syllabus/syllabusDetail"
import { modelNotFound } from "../http/router"
import { MODELS } from "../http/models"

export type LockedLibrarySubmission = { id: string; verified: boolean }

export interface LibraryDecisionTx extends SignatureTx {
  notifications: NotificationScope
  exports: ExportRequestTx
  teachersFor(syllabusId: string): Promise<string[]>
  approvalId(revisionId: string): Promise<string | null>
  markApproved(syllabusId: string, version: number): Promise<void>
  lockedDecisionBlock(syllabusId: string, reviewer?: Reviewer): Promise<string | null>
  dueOn(syllabusId: string): Promise<string | null>
  lockSyllabus(id: string): Promise<DecisionSyllabus | null>
  lockSubmission(revisionId: string): Promise<LockedLibrarySubmission | null>
  latestRevisionId(syllabusId: string): Promise<string | null>
  revisionStage(revisionId: string): Promise<string | null>
  markVerified(submissionId: string, actorId: string, now: number, verifiedOn: string): Promise<void>
  lockRevision(id: string): Promise<DecisionRevision | null>
  requestCorrection(revisionId: string, justification: string, stage: string, actorId: string, now: number, comments?: CorrectionComment[] | null): Promise<void>
  markCorrectionRequested(syllabusId: string, version: number, now: number): Promise<void>
}

export type LibraryDecisionDeps = {
  bridge: BridgeDeps
  store: Pick<ReviewDetailStore, "revision" | "syllabus" | "userName" | "snapshot">
  settings: () => SignatureSettings
  verify?: Verifier
  now: () => number
  today?: () => string
  newId?: () => string
  transaction<T>(work: (tx: LibraryDecisionTx) => Promise<T>): Promise<T>
}

const LIBRARY = "biblioteca"
const TO_TEACHER = "Bibliografía firmada. Queda pendiente la firma del docente."
const FINISHED = "Sílabo firmado y aprobado."
const OTHER = OTHER_REASON
export { LIBRARY_COMMENT_REASONS }

export type BoundRevision = { revision: ReviewRevision; syllabus: DetailSyllabus }

type Bound = BoundRevision & { session: AppSession }

export async function loadBoundRevision(store: Pick<ReviewDetailStore, "revision" | "syllabus">, revisionId: string, userId: string): Promise<BoundRevision | null> {
  const revision = isUuid(revisionId) ? await store.revision(revisionId) : null
  const syllabus = revision === null ? null : await store.syllabus(revision.syllabusId, userId)
  return revision === null || syllabus === null ? null : { revision, syllabus }
}

async function bindRevision(request: Request, revisionId: string, deps: LibraryDecisionDeps): Promise<Bound | Response> {
  let bound: BoundRevision | null = null
  const session = await requireSession(
    request,
    {
      verified: true,
      activeRole: "required",
      afterAuthentication: async (user) => {
        bound = await loadBoundRevision(deps.store, revisionId, user.id)
        return bound === null ? modelNotFound(MODELS.revision, revisionId) : null
      },
    },
    deps.bridge,
  )
  if (session instanceof Response) return session
  if (bound === null) return modelNotFound(MODELS.revision, revisionId)
  return { session, ...(bound as BoundRevision) }
}

function rejectRevision(message: string): never {
  throw new Rejected(validationError({ revision: [message] }))
}

function phpTrim(value: string): string {
  return value.replace(/^[ \t\n\r\0\x0B]+|(?<![ \t\n\r\0\x0B])[ \t\n\r\0\x0B]+$/g, "")
}

export function commentText(codes: string[], other: string | null, bookLines: string[] = []): string {
  const parts = [...bookLines, ...codes.filter((code) => code !== OTHER).map((code) => LIBRARY_COMMENT_REASONS[code])]
  if (codes.includes(OTHER)) parts.push(phpTrim(other ?? "").replace(/(?<![. ])[. ]+$/, ""))
  return `${parts.join("; ")}.`
}

const NO_SUCH_BOOK = "El libro elegido no está en la bibliografía."
const CHOOSE_BOOK = "Elija al menos un libro."
const REASONS_ON_BOOKS = "Marque los motivos en el libro que corresponde."

/** Each chosen book becomes a comment on its bibliography field, like Coordinación's comments, so the teacher sees it next to the field. */
function bookCommentsFor(snapshot: unknown, input: PhpArray): CorrectionComment[] | Response {
  const sections = list(record(snapshot).sections ?? []).map(record)
  const sectionOf = new Map(sections.flatMap((section) => list(section.fields ?? []).map((field) => [String(record(field).key ?? ""), String(section.key ?? "")] as const)))
  const known = libraryBooks(sections.flatMap((section) => list(section.fields ?? []).map(record)))
  if (known.length > 0 && list(input.books ?? []).length === 0) return validationError({ books: [CHOOSE_BOOK] })
  if (known.length > 0 && list(input.reasons ?? []).length > 0) return validationError({ reasons: [REASONS_ON_BOOKS] })
  const comments: CorrectionComment[] = []
  for (const [position, entry] of list(input.books ?? []).entries()) {
    const item = record(entry)
    const book = known.find((candidate) => candidate.field === item.field && candidate.index === Number(item.index))
    if (book === undefined) return validationError({ [`books.${position}`]: [NO_SUCH_BOOK] })
    const text = bookReasons(list(item.reasons ?? []) as string[], typeof item.other === "string" ? item.other : null)
    comments.push({ section_key: sectionOf.get(book.field) ?? "", field_key: book.field, label: book.label, part: bookPart(book), quote: null, text: `${text.charAt(0).toLocaleUpperCase("es")}${text.slice(1)}` })
  }
  return comments
}

async function signedSettle(original: Request, deps: LibraryDecisionDeps, work: () => Promise<Response>): Promise<Response> {
  return settle(original, deps, async () => {
    try {
      return await work()
    } catch (error) {
      if (error instanceof SignatureRejected) return validationError({ signature: [error.message] })
      throw error
    }
  })
}

export async function verifyLibraryReview(request: Request, revisionId: string, deps: LibraryDecisionDeps): Promise<Response> {
  const original = request.clone()
  const bound = await bindRevision(original, revisionId, deps)
  if (bound instanceof Response) return bound
  const { session, revision, syllabus } = bound
  if (!hasRole(session, ROLE_LIBRARIAN)) return forbidden()
  const input: PhpArray = await requestInput(request)
  const { errors } = await validateSchema(signatureSchema, input)
  if (errors !== null) return validationError(errors)
  return verifyBoundRevision(original, session, { revision, syllabus }, input, deps)
}

export const VERIFICATION_DATE_FIELD = "fecha_verificacion"

export async function verifyBoundRevision(original: Request, session: AppSession, { revision, syllabus }: BoundRevision, input: PhpArray, deps: LibraryDecisionDeps): Promise<Response> {
  const period = syllabus.periodStartsOn === undefined || syllabus.periodEndsOn === undefined ? null : { startsOn: syllabus.periodStartsOn, endsOn: syllabus.periodEndsOn }
  const dateError = signingDateError(input[VERIFICATION_DATE_FIELD], "fecha de verificación", period)
  const verifiedOn = calendarDate(input[VERIFICATION_DATE_FIELD])
  return signedSettle(original, deps, async () => {
    const signature = decisionSignatureFrom(input.signature)
    if (!mayReview(session, syllabus)) return forbidden()
    const closed = decisionBlock(syllabus)
    if (closed !== null) return blockedDecision(closed)
    const settings = deps.settings()
    const actor = { id: session.user.id, name: (await deps.store.userName(session.user.id)) ?? "" }
    const message = await deps.transaction(async (tx) => {
      const block = await tx.lockedDecisionBlock(revision.syllabusId, session.activeRole)
      const locked = await tx.lockSyllabus(revision.syllabusId)
      if (locked === null) throw new Missing(MODELS.syllabus, revision.syllabusId)
      const submission = await tx.lockSubmission(revision.id)
      if (submission === null) throw new Missing(MODELS.submission)
      if (submission.verified) return revision.finalTeacherSignature ? TO_TEACHER : FINISHED
      // La fecha se exige solo si hay algo que decidir: reintentar una verificación ya hecha no depende de ella.
      if (dateError !== null || verifiedOn === null) throw new Rejected(validationError({ [VERIFICATION_DATE_FIELD]: [dateError ?? "Elija la fecha de verificación en el calendario."] }))
      if (locked.state !== "en_revision" || (await tx.latestRevisionId(locked.id)) !== revision.id || (await tx.revisionStage(revision.id)) !== LIBRARY) {
        rejectRevision("Este sílabo ya no está pendiente de revisión por Biblioteca.")
      }
      if (block !== null) rejectRevision(block)
      const now = deps.now()
      await signDecision(tx, { revision: { id: revision.id, syllabusId: locked.id, number: revision.number, fingerprint: revision.fingerprint }, role: LIBRARY, signature, actor, now }, settings, deps.verify)
      await tx.markVerified(submission.id, session.user.id, now, verifiedOn)
      if (revision.finalTeacherSignature) {
        await scheduleWorkflowNotification(tx.notifications, {
          syllabusId: locked.id,
          eventType: "silabo.pendiente_firma",
          deduplicationKey: `silabo.pendiente_firma:${revision.id}`,
          recipientIds: await tx.teachersFor(locked.id),
        })
        return TO_TEACHER
      }
      const approvalId = await tx.approvalId(revision.id)
      if (approvalId === null) rejectRevision("Este sílabo ya no está pendiente de revisión por Biblioteca.")
      await tx.markApproved(locked.id, locked.version + 1)
      if ((await tx.exports.existingArtifact(revision.id, approvalId)) === null) {
        await requestExport(tx.exports, { revisionId: revision.id, syllabusId: locked.id, key: approvalId, actor: { id: actor.id }, now, newId: deps.newId ?? uuid7 })
      }
      return FINISHED
    })
    return apiJson({ message }, 201)
  })
}

export function commentRefusal(session: AppSession, syllabus: DetailSyllabus, today = institutionToday()): Response | null {
  if (!hasRole(session, ROLE_LIBRARIAN) || !mayReview(session, syllabus)) return forbidden()
  const block = correctionBlock(syllabus, today)
  return block === null ? null : blockedDecision(block)
}

export async function commentLibraryReview(request: Request, revisionId: string, deps: LibraryDecisionDeps): Promise<Response> {
  const original = request.clone()
  const bound = await bindRevision(original, revisionId, deps)
  if (bound instanceof Response) return bound
  const { session, revision, syllabus } = bound
  const refusal = commentRefusal(session, syllabus, (deps.today ?? institutionToday)())
  if (refusal !== null) return refusal
  const input: PhpArray = await requestInput(request)
  const { errors } = await validateSchema(libraryCommentSchema, input)
  if (errors !== null) return validationError(errors)
  return commentBoundRevision(original, session, { revision, syllabus }, input, deps)
}

export async function commentBoundRevision(original: Request, session: AppSession, { revision }: BoundRevision, input: PhpArray, deps: LibraryDecisionDeps): Promise<Response> {
  const comments = bookCommentsFor(await deps.store.snapshot(revision.id), input)
  if (comments instanceof Response) return comments
  const justification = comments.length > 0 ? correctionCommentsText(comments) : commentText(list(input.reasons ?? []) as string[], typeof input.other === "string" ? input.other : null)
  return settle(original, deps, async () => {
    await deps.transaction(async (tx) => {
      const lockedBlock = await tx.lockedDecisionBlock(revision.syllabusId, session.activeRole)
      const locked = await tx.lockSyllabus(revision.syllabusId)
      if (locked === null) throw new Missing(MODELS.syllabus, revision.syllabusId)
      if (locked.state !== "en_revision" || (await tx.latestRevisionId(locked.id)) !== revision.id) rejectRevision("La revisión dejó de estar disponible para solicitar corrección.")
      if (lockedBlock !== null) rejectRevision(lockedBlock)
      await rejectLateCorrection(tx, locked.id, (deps.today ?? institutionToday)())
      const current = await tx.lockRevision(revision.id)
      if (current === null) throw new Missing(MODELS.revision, revision.id)
      if (current.correctionRequested) rejectRevision("Esta revisión ya tiene una solicitud de corrección.")
      if ((await tx.revisionStage(revision.id)) !== LIBRARY) rejectRevision("La revisión está a cargo de otro revisor en esta etapa.")
      const now = deps.now()
      await tx.requestCorrection(revision.id, justification, LIBRARY, session.user.id, now, comments)
      await tx.markCorrectionRequested(locked.id, locked.version + 1, now)
      await scheduleWorkflowNotification(tx.notifications, {
        syllabusId: locked.id,
        eventType: "silabo.correccion_solicitada",
        deduplicationKey: `silabo.correccion_solicitada:${revision.id}`,
        correctionAuthor: "Biblioteca",
        recipientIds: await tx.teachersFor(locked.id),
      })
    })
    return apiJson({ message: "Corrección solicitada." }, 201)
  })
}
