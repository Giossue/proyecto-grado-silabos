import { reviewStage } from "@silabos/shared/lib/reviewStages"
import { HttpFailure } from "../http/failures"
import { defaultBridgeDeps } from "../auth/requireSession"
import type { BridgeDeps, AppSession } from "../auth/types"
import { isUuid } from "../academic/structure"
import { aborted, apiJson, validationError } from "../http/responses"
import { presentationLogos } from "../configuration/institutionalLogos"
import { createLogoStore, type LogoStore } from "../shared/logoStore"
import type { PrismaService } from "../../prisma/prisma.service"
import { isPhpArray, list, phpShape, phpString, record, type PhpRecord } from "../configuration/phpValues"
import { templatePresentationOf } from "../configuration/templatePresentation"
import { TemplateValidationError } from "../configuration/templateRuntime"
import { createLibraryReviewRepository } from "../library/reviewQueries"
import { libraryReviewPayload, type LibraryReviewDetailDeps } from "../library/reviewDetail"
import { authorizeListing, type LibraryReviewRepository } from "../library/reviews"
import { isoFromSeconds } from "./draftField"
import { dataGet, shiftLabel } from "./identificationCard"
import { convocationAllowsDecisions, decisionBlock, hasRole, mayReview, pendingForMe, processAvailability, ROLE_COORDINATOR } from "./policy"
import { visibleStatusResponsible } from "@silabos/shared/lib/syllabusVisibleStatus"
import { correctionCommentsText } from "@silabos/shared/lib/correctionComments"
import { INSTITUTIONAL } from "../configuration/templateRuntime"
import { teacherEditableKeys } from "./reviewDecisionStore"
import { canonicalJson, flatten } from "./revisionDiff"
import { periodDatesOf } from "./signingDate"
import { presentSnapshot, signedDocumentVariables, signingStatement, snapshotDefinition, type SignatureRecord, type SignedFacts } from "./snapshotDocuments"
import { signatureSummary, type DetailSyllabus, type ReviewComment } from "./syllabusDetail"
import { createReviewDetailStore } from "./reviewDetailQueries"
import { modelNotFound } from "../http/router"
import { MODELS } from "../http/models"
import { requireBound, type Binder } from "./boundSession"
import { pdfResponse } from "../configuration/templateFormRoutes"
import { signatureQrImages } from "../documents/syllabusExport"
import { snapshotPdfResponse, type SyllabusPdfDeps } from "./syllabusPdf"

export type ReviewRevision = { id: string; syllabusId: string; number: number; submittedAt: number; submittedBy: string; fingerprint: string; finalTeacherSignature?: boolean }

export type HistoryEntry = {
  id: string
  number: number
  submittedAt: string
  submittedBy: string
  coordination: { at: string; reviewerId: string; reviewer: string } | null
  approval: { at: string; approverId: string; approver: string } | null
  library: { verifiedAt: string | null; verifier: string | null; inherited: boolean } | null
  correction: { stage: string; at: string; by: string | null; justification: string | null } | null
  teacherSignature?: { at: string; by: string | null } | null
}

export type LibrarySubmissionRow = { sentAt: number; sentBy: string; verifiedAt: string | null; verifiedBy: string | null; state: string; outcome: string | null; responsibleId: string | null }

export interface ReviewDetailStore {
  revision(id: string): Promise<ReviewRevision | null>
  syllabus(id: string, userId: string): Promise<DetailSyllabus | null>
  teachers(syllabusId: string): Promise<string[]>
  history(syllabusId: string): Promise<HistoryEntry[]>
  snapshot(revisionId: string): Promise<unknown>
  signatures(syllabusId: string, revisionId?: string): Promise<SignatureRecord[]>
  /** Revisión de Coordinación y verificación de Biblioteca que el documento imprime (nombres y fechas). */
  signedFacts(syllabusId: string, revision: { id: string; number: number }): Promise<Pick<SignedFacts, "coordination" | "verification" | "delivery">>
  librarySubmission(revisionId: string): Promise<LibrarySubmissionRow | null>
  userName(id: string): Promise<string | null>
  comments(syllabusId: string, stage: string): Promise<ReviewComment[]>
}

export type ReviewDetailDeps = {
  bridge: BridgeDeps
  store: ReviewDetailStore
  libraryReviews: LibraryReviewRepository
  logos: LogoStore
  editableFields?: (syllabus: DetailSyllabus) => Promise<ReadonlySet<string>>
}

export function defaultReviewDetailDeps(prisma: PrismaService): ReviewDetailDeps {
  return {
    bridge: defaultBridgeDeps(),
    store: createReviewDetailStore(prisma),
    libraryReviews: createLibraryReviewRepository(prisma),
    logos: createLogoStore(prisma),
    editableFields: () => teacherEditableKeys(prisma),
  }
}

function commentableSnapshot(snapshot: PhpRecord, editable: ReadonlySet<string>): PhpRecord {
  if (!isPhpArray(snapshot.sections)) return snapshot
  return {
    ...snapshot,
    sections: list(snapshot.sections).map((section) => ({
      ...record(section),
      fields: list(record(section).fields ?? []).map((field) => ({ ...record(field), commentable: record(field).quien_llena !== INSTITUTIONAL && editable.has(phpString(record(field).key)) })),
    })),
  }
}

async function previousComments(deps: ReviewDetailDeps, syllabusId: string, previous: HistoryEntry | undefined, current: unknown) {
  if (previous === undefined || previous.correction?.stage !== COORDINATION) return null
  const comment = (await deps.store.comments(syllabusId, COORDINATION)).find((item) => item.revision_number === previous.number)
  if (comment?.field_comments === undefined) return null
  const before = flatten(await deps.store.snapshot(previous.id))
  const after = flatten(current)
  return {
    revision_number: previous.number,
    commented_by: comment.commented_by,
    commented_at: comment.commented_at,
    note: comment.comment === correctionCommentsText(comment.field_comments) ? null : comment.comment,
    comments: comment.field_comments.map((anchored) => {
      const key = `${anchored.section_key}.${anchored.field_key}`
      const old = before.get(key)?.value ?? null
      const now = after.get(key)?.value ?? null
      return { ...anchored, before: old, after: now, changed: canonicalJson(old) !== canonicalJson(now) }
    }),
  }
}

const LIBRARY = "biblioteca"
const COORDINATION = "coordinacion"
const WEIGHTS: Record<string, number> = { enviado: 0, coordinacion_aprobo: 1, correccion: 2, aprobado: 2, biblioteca_verifico: 3, devuelto_biblioteca: 3, docente_firmo: 4 }

function revisionStage(entry: HistoryEntry | undefined, finalTeacherSignature: boolean | undefined): string | null {
  if (entry === undefined) return null
  return reviewStage({ approved: entry.approval !== null, verified: Boolean(entry.library?.verifiedAt), finalTeacherSignature: finalTeacherSignature === true })
}

function stageForRole(session: AppSession): string | null {
  const role = session.activeRole?.role
  return role === "bibliotecario" ? LIBRARY : role === "coordinador" ? COORDINATION : null
}

function byNumber(history: HistoryEntry[]): HistoryEntry[] {
  return history.toSorted((left, right) => left.number - right.number)
}

function compareStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0
}

type TimelineEvent = { kind: string; at: string | null; revision_id: string; revision_number: number; by: string | null; comment: string | null; previous_id: string | null }

export function reviewTimeline(history: HistoryEntry[]): TimelineEvent[] {
  const events: TimelineEvent[] = []
  const event = (item: HistoryEntry, kind: string, at: string | null, by: string | null, comment: string | null = null, previous: string | null = null): TimelineEvent => ({
    kind,
    at,
    revision_id: item.id,
    revision_number: item.number,
    by,
    comment,
    previous_id: previous,
  })
  history.forEach((item, index) => {
    events.push(event(item, "enviado", item.submittedAt, item.submittedBy, null, history[index - 1]?.id ?? null))
    if (item.library !== null && item.library.verifiedAt !== null && !item.library.inherited) events.push(event(item, "biblioteca_verifico", item.library.verifiedAt, item.library.verifier))
    const approvedHere = item.approval !== null && item.coordination !== null && item.approval.approverId === item.coordination.reviewerId
    if (item.coordination !== null && !approvedHere) events.push(event(item, "coordinacion_aprobo", item.coordination.at, item.coordination.reviewer))
    if (item.correction !== null) {
      const fromLibrary = item.correction.stage === LIBRARY
      events.push(event(item, fromLibrary ? "devuelto_biblioteca" : "correccion", item.correction.at, fromLibrary ? null : item.correction.by, fromLibrary ? null : item.correction.justification))
    }
    if (item.approval !== null) events.push(event(item, "aprobado", item.approval.at, approvedHere ? item.coordination!.reviewer : null))
    if (item.teacherSignature) events.push(event(item, "docente_firmo", item.teacherSignature.at, item.teacherSignature.by))
  })
  return events.sort(
    (left, right) =>
      compareStrings(right.at ?? "", left.at ?? "") || right.revision_number - left.revision_number || WEIGHTS[right.kind] - WEIGHTS[left.kind],
  )
}

async function bindRevision(revisionId: string, deps: Pick<ReviewDetailDeps, "store">, userId: string) {
  const revision = isUuid(revisionId) ? await deps.store.revision(revisionId) : null
  const syllabus = revision === null ? null : await deps.store.syllabus(revision.syllabusId, userId)
  return revision === null || syllabus === null ? null : { revision, syllabus }
}

async function signedReviewSnapshot(
  store: ReviewDetailStore,
  syllabus: DetailSyllabus,
  revision: ReviewRevision,
  current: HistoryEntry | undefined,
  signatures: SignatureRecord[],
  fotografia: PhpRecord,
): Promise<PhpRecord> {
  const facts = await store.signedFacts(syllabus.id, revision)
  const approval = current?.approval ? { approver: current.approval.approver, at: Date.parse(current.approval.at) / 1000 } : null
  return { ...fotografia, template_variables: signedDocumentVariables(fotografia, { ...facts, submittedAt: revision.submittedAt, approval, signatures }) }
}

async function respond(request: Request, deps: ReviewDetailDeps, build: () => Promise<PhpRecord>): Promise<Response> {
  try {
    return apiJson(phpShape(await build()))
  } catch (error) {
    if (error instanceof HttpFailure) return error.response
    if (error instanceof TemplateValidationError) return validationError(error.errors)
    throw error
  }
}

export function reviewDetailBinder(revisionId: string, deps: Pick<ReviewDetailDeps, "store">): Binder<{ revision: ReviewRevision; syllabus: DetailSyllabus }> {
  return async (user) => (await bindRevision(revisionId, deps, user.id)) ?? modelNotFound(MODELS.revision, revisionId)
}

export async function coordinationReviewDetail(request: Request, revisionId: string, deps: ReviewDetailDeps): Promise<Response> {
  const bound = await requireBound(request, reviewDetailBinder(revisionId, deps), deps.bridge)
  if (bound instanceof Response) return bound
  return coordinationReviewDetailFor(request, bound.session, bound.bound, deps)
}

export async function coordinationReviewDetailFor(
  request: Request,
  session: AppSession,
  { revision, syllabus }: { revision: ReviewRevision; syllabus: DetailSyllabus },
  deps: ReviewDetailDeps,
): Promise<Response> {
  if (!mayReview(session, syllabus)) return aborted(403)
  return respond(request, deps, async () => {
    const history = byNumber(await deps.store.history(syllabus.id))
    const latest = history[history.length - 1]
    const block = decisionBlock(syllabus)
    const myStage = stageForRole(session)
    const stage = syllabus.state === "en_revision" && latest?.id === revision.id ? revisionStage(history.find((item) => item.id === revision.id), revision.finalTeacherSignature) : null
    const fotografia = record(await deps.store.snapshot(revision.id))
    const definition = snapshotDefinition(fotografia)
    const canDecide = block === null && stage !== null && stage === myStage
    const signatures = await deps.store.signatures(syllabus.id, revision.id)
    const mustSign = canDecide && myStage === COORDINATION && !signatures.some((signature) => signature.role === COORDINATION)
    const current = history.find((item) => item.id === revision.id)
    const correction = current?.correction ?? null
    const ownComments =
      correction?.stage === COORDINATION ? ((await deps.store.comments(syllabus.id, COORDINATION)).find((item) => item.revision_number === revision.number)?.field_comments ?? null) : null
    const editable = deps.editableFields ? await deps.editableFields(syllabus) : new Set<string>()
    const shown = await signedReviewSnapshot(deps.store, syllabus, revision, current, signatures, fotografia)
    return {
      syllabus: {
        id: syllabus.id,
        subject: syllabus.subject,
        code: syllabus.code,
        period: syllabus.period,
        period_dates: periodDatesOf(syllabus),
        state: syllabus.state,
        estado_visible: syllabus.visibleStatus,
        responsable: visibleStatusResponsible(syllabus.visibleStatus),
        pendiente_de_mi: pendingForMe(session, syllabus, syllabus.visibleStatus, null),
        proceso_disponibilidad: processAvailability(syllabus, null),
        stage,
        teachers: await deps.store.teachers(syllabus.id),
        parallels: [syllabus.parallel],
        shift: shiftLabel(dataGet(syllabus.context, "parallel.shift")),
      },
      my_stage: myStage,
      can_decide: canDecide,
      signing_statement: mustSign ? signingStatement(syllabus.id, COORDINATION, revision.fingerprint) : null,
      signatures: signatureSummary(signatures),
      presentation: templatePresentationOf(definition, await presentationLogos(request, dataGet(syllabus.context, "career.faculty_id"), deps.logos)),
      revision: {
        id: revision.id,
        number: revision.number,
        submitted_at: isoFromSeconds(revision.submittedAt),
        submitted_by: revision.submittedBy,
        snapshot: commentableSnapshot(presentSnapshot(shown, { origins: true }), editable),
        is_current: latest?.id === revision.id,
      },
      history: history.map((item) => ({
        id: item.id,
        number: item.number,
        submitted_at: item.submittedAt,
        submitted_by: item.submittedBy,
        coordination_reviewed_at: item.coordination?.at ?? null,
        coordination_reviewed_by: item.coordination?.reviewer ?? null,
        approved_at: item.approval?.at ?? null,
        approved_by: item.approval?.approver ?? null,
      })),
      timeline: reviewTimeline(history),
      correction_request:
        correction === null
          ? null
          : {
              justification: correction.stage === LIBRARY ? null : correction.justification,
              stage: correction.stage,
              requested_by: correction.stage === LIBRARY ? null : correction.by,
              requested_at: correction.at,
              ...(ownComments === null ? {} : { comments: ownComments }),
            },
      previous_comments: await previousComments(deps, syllabus.id, history[history.findIndex((item) => item.id === revision.id) - 1], fotografia),
      decisions_allowed: block === null,
      convocation_closed: !convocationAllowsDecisions(syllabus.convocationState),
      decision_block: block,
      reset: {
        allowed: block === null && myStage === COORDINATION && syllabus.state === "aprobado",
        erases_history: syllabus.state === "aprobado",
        revisions: history.length,
        signatures: signatures.length,
        has_pdf: syllabus.state === "aprobado",
      },
    }
  })
}

export type ReviewPdfDocuments = Pick<SyllabusPdfDeps, "pdf" | "approvedPdf">

export async function coordinationReviewPdf(request: Request, revisionId: string, deps: ReviewDetailDeps, documents: ReviewPdfDocuments): Promise<Response> {
  const bound = await requireBound(request, reviewDetailBinder(revisionId, deps), deps.bridge)
  if (bound instanceof Response) return bound
  return coordinationReviewPdfFor(bound.session, bound.bound, deps, documents)
}

export async function coordinationReviewPdfFor(
  session: AppSession,
  { revision, syllabus }: { revision: ReviewRevision; syllabus: DetailSyllabus },
  deps: Pick<ReviewDetailDeps, "store">,
  documents: ReviewPdfDocuments,
): Promise<Response> {
  if (!hasRole(session, ROLE_COORDINATOR) || !mayReview(session, syllabus)) return aborted(403)
  return revisionPdfFor({ revision, syllabus }, deps, documents)
}

/** El PDF de una revisión tal como saldrá (o el guardado si ya se aprobó). Quien llama ya comprobó que su rol pueda verla. */
export async function revisionPdfFor(
  { revision, syllabus }: { revision: ReviewRevision; syllabus: DetailSyllabus },
  deps: Pick<ReviewDetailDeps, "store">,
  documents: ReviewPdfDocuments,
): Promise<Response> {
  let shown: PhpRecord
  let images: Record<string, Buffer> = {}
  let latest: HistoryEntry | undefined
  try {
    const history = byNumber(await deps.store.history(syllabus.id))
    latest = history[history.length - 1]
    const current = history.find((item) => item.id === revision.id)
    if (current?.approval) {
      const stored = await documents.approvedPdf(revision.id)
      if (stored?.state === "ready") return pdfResponse(stored.pdf, "silabo.pdf")
    }
    const fotografia = record(await deps.store.snapshot(revision.id))
    const signatures = await deps.store.signatures(syllabus.id, revision.id)
    shown = await signedReviewSnapshot(deps.store, syllabus, revision, current, signatures, fotografia)
    images = await signatureQrImages(fotografia, signatures)
  } catch (error) {
    if (error instanceof HttpFailure) return error.response
    if (error instanceof TemplateValidationError) return validationError(error.errors)
    throw error
  }
  const word = syllabus.state === "en_revision" && latest?.id === revision.id ? "current" : "pinned"
  return snapshotPdfResponse(shown, word, documents.pdf, { syllabus: syllabus.id, revision: revision.id }, images)
}

export async function libraryReviewDetail(request: Request, revisionId: string, deps: ReviewDetailDeps & Pick<LibraryReviewDetailDeps, "syllabusStore">): Promise<Response> {
  let revision: ReviewRevision | null = null
  const authorized = await authorizeListing(request, { bridge: deps.bridge, reviews: deps.libraryReviews }, async () => {
    revision = isUuid(revisionId) ? await deps.store.revision(revisionId) : null
    return revision === null ? modelNotFound(MODELS.revision, revisionId) : null
  })
  if (authorized instanceof Response) return authorized
  if (revision === null) return modelNotFound(MODELS.revision, revisionId)
  const bound = revision as ReviewRevision
  return libraryReviewPayload(request, authorized.session, bound, deps)
}
