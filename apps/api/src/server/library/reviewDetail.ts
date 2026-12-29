import { reviewStage } from "@silabos/shared/lib/reviewStages"
import { HttpFailure } from "../http/failures"
import type { AppSession } from "../auth/types"
import { aborted, apiJson, validationError } from "../http/responses"
import type { LogoStore } from "../shared/logoStore"
import { presentationLogos } from "../configuration/institutionalLogos"
import { isPhpArray, list, phpShape, record, type PhpRecord } from "../configuration/phpValues"
import { templatePresentationOf } from "../configuration/templatePresentation"
import { TemplateValidationError } from "../configuration/templateRuntime"
import { LIBRARY_COMMENT_REASONS } from "@silabos/shared/schemas/library"
import { isoFromSeconds } from "../syllabus/draftField"
import { dataGet } from "../syllabus/identificationCard"
import { institutionToday } from "../shared/clock"
import { deadlinePassed, decisionBlock, pendingForMe, processAvailability } from "../syllabus/policy"
import { visibleStatusResponsible } from "@silabos/shared/lib/syllabusVisibleStatus"
import { periodDatesOf } from "../syllabus/signingDate"
import { presentSnapshot, signedDocumentVariables, signingStatement, snapshotDefinition, type SignatureRecord } from "../syllabus/snapshotDocuments"
import { signatureSummary, type SyllabusDetailStore } from "../syllabus/syllabusDetail"
import type { ReviewDetailStore, ReviewRevision } from "../syllabus/reviewDetails"
import { syllabusEvents, type HistoryEntry } from "../syllabus/reviewTimeline"
import type { LibraryReviewRepository } from "./reviews"

export type LibraryReviewDetailDeps = {
  store: ReviewDetailStore
  libraryReviews: LibraryReviewRepository
  logos: LogoStore
  today?: () => string
  syllabusStore: Pick<SyllabusDetailStore, "revisions" | "signedFacts">
}

const LIBRARY = "biblioteca"

function revisionStage(entry: HistoryEntry | undefined): string | null {
  if (entry === undefined) return null
  return reviewStage({ approved: entry.approval !== null, verified: Boolean(entry.library?.verifiedAt) })
}

/** The whole signed syllabus, which Library reads only once Coordination has approved it. */
async function approvedDocument(syllabusId: string, signatures: SignatureRecord[], deps: LibraryReviewDetailDeps): Promise<PhpRecord | null> {
  const approved = (await deps.syllabusStore.revisions(syllabusId)).filter((revision) => revision.approval !== null).sort((left, right) => left.number - right.number).at(-1)
  if (approved === undefined) return null
  const stored = record(await deps.store.snapshot(approved.id))
  const facts = await deps.syllabusStore.signedFacts(syllabusId, approved)
  const variables = signedDocumentVariables(stored, { ...facts, submittedAt: approved.submittedAt, approval: approved.approval, signatures })
  const snapshot = presentSnapshot({ ...stored, template_variables: variables })
  return {
    revision_id: approved.id,
    approved_at: isoFromSeconds((approved.approval as { at: number }).at),
    sections: isPhpArray(snapshot.sections) ? snapshot.sections : [],
    template_variables: variables,
  }
}

async function respond(build: () => Promise<PhpRecord>): Promise<Response> {
  try {
    return apiJson(phpShape(await build()))
  } catch (error) {
    if (error instanceof HttpFailure) return error.response
    if (error instanceof TemplateValidationError) return validationError(error.errors)
    throw error
  }
}

export async function libraryReviewPayload(request: Request, session: AppSession, bound: ReviewRevision, deps: LibraryReviewDetailDeps): Promise<Response> {
  const submission = await deps.store.librarySubmission(bound.id)
  if (submission === null) return aborted(404)
  const syllabus = await deps.store.syllabus(bound.syllabusId, session.user.id)
  const summary = syllabus === null ? undefined : (await deps.libraryReviews.summaries([syllabus.id])).get(syllabus.id)
  if (syllabus === null || summary === undefined) return aborted(404)
  return respond(async () => {
    const history = await deps.store.history(syllabus.id)
    const entry = history.find((item) => item.id === bound.id)
    const responsible = submission.responsibleId === null ? null : await deps.store.userName(submission.responsibleId)
    const block = decisionBlock(syllabus)
    const reviewable = submission.state === "pendiente" && syllabus.state === "en_revision" && revisionStage(entry) === LIBRARY && block === null
    const newer = history.some((item) => item.number > bound.number)
    const latest = history.reduce<HistoryEntry | undefined>((found, item) => (found === undefined || item.number > found.number ? item : found), undefined)
    const signatures = await deps.store.signatures(syllabus.id, bound.id)
    const snapshot = presentSnapshot(record(await deps.store.snapshot(bound.id)))
    const definition = snapshotDefinition(snapshot)
    const libraryKeys = list(definition.library_sections ?? [])
    const document = syllabus.state === "aprobado" ? await approvedDocument(syllabus.id, signatures, deps) : null
    return {
      review: {
        syllabus_id: syllabus.id,
        subject: summary.subject,
        code: summary.code,
        faculty: summary.faculty,
        career: summary.career,
        period: summary.period,
        period_dates: periodDatesOf(syllabus),
        parallels: [summary.parallel],
        teachers: summary.teachers,
        revision_number: bound.number,
        revision_id: bound.id,
        sent_at: isoFromSeconds(submission.sentAt),
        sent_by: submission.sentBy,
        timeline: syllabusEvents(history),
        state: submission.state,
        outcome: submission.state !== "pendiente" && typeof submission.outcome === "string" ? submission.outcome : null,
        syllabus_state: syllabus.state,
        estado_visible: syllabus.visibleStatus,
        responsable: visibleStatusResponsible(syllabus.visibleStatus),
        pendiente_de_mi: pendingForMe(session, syllabus, syllabus.visibleStatus, null),
        proceso_disponibilidad: processAvailability(syllabus, null),
        review_stage: syllabus.state === "en_revision" ? revisionStage(latest) : null,
        newer_submission: newer,
        responsible,
        assigned_to_other: submission.state === "pendiente" && submission.responsibleId !== null && submission.responsibleId !== session.user.id,
        can_comment: reviewable,
        can_verify: reviewable,
        decision_block: block,
        deadline_passed: deadlinePassed(syllabus, (deps.today ?? institutionToday)()),
        signing_statement: reviewable && !signatures.some((signature) => signature.role === LIBRARY) ? signingStatement(syllabus.id, LIBRARY, bound.fingerprint) : null,
        signatures: signatureSummary(signatures),
        verified_at: submission.verifiedAt,
        verified_by: submission.verifiedBy,
        approved_at: document?.approved_at ?? null,
        approved_document: document,
        presentation: templatePresentationOf(definition, await presentationLogos(request, dataGet(syllabus.context, "career.faculty_id"), deps.logos)),
        template_variables: isPhpArray(snapshot.template_variables) ? snapshot.template_variables : [],
        sections: list(isPhpArray(snapshot.sections) ? snapshot.sections : []).filter((section) => isPhpArray(section) && libraryKeys.includes(record(section).key ?? null)),
        comments: (await deps.store.comments(syllabus.id, LIBRARY)).map(({ comment, commented_at, commented_by, revision_number }) => ({ comment, commented_at, commented_by, revision_number })),
        comment_reasons: Object.entries(LIBRARY_COMMENT_REASONS).map(([code, label]) => ({ code, label })),
      },
    }
  })
}
