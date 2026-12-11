import { HttpFailure, Missing } from "../http/failures"
import type { PrismaService } from "../../prisma/prisma.service"
import { defaultBridgeDeps } from "../auth/requireSession"
import type { BridgeDeps, AppSession } from "../auth/types"
import { isUuid } from "../academic/structure"
import { requestInput, type PhpArray } from "../http/input"
import { expectsJson } from "../http/request"
import { aborted, forbidden, apiJson, validationError } from "../http/responses"
import type { z } from "zod"
import { lockVersionSchema, submissionSchema } from "@silabos/shared/schemas/syllabus"
import { validateSchema } from "../http/schemaValidation"
import { uuid7 } from "../http/uuid7"
import { isPhpArray, list, phpIntCast, record, type PhpRecord } from "../configuration/phpValues"
import { TemplateValidationError } from "../configuration/templateRuntime"
import { scheduleWorkflowNotification, type NotificationScope } from "../notifications/store"
import { institutionToday } from "../shared/clock"
import { canonicalHash } from "../documents/canonicalJson"
import { requestExport, type ExportRequestTx } from "../documents/syllabusExport"
import { SignatureRejected, signatureSettings, type SignatureSettings } from "../signatures/cmsVerifier"
import { decisionSignatureFrom } from "../signatures/decisionSignature"
import { signDecision, type SignatureTx, type Verifier } from "../signatures/signDecision"
import { editableState, hasRole, isRunning, ROLE_TEACHER } from "./policy"
import { signingStatement, snapshotDefinition } from "./snapshotDocuments"
import type { DetailSyllabus } from "./syllabusDetail"
import { createSubmissionDeps } from "./submissionStore"
import { modelNotFound } from "../http/router"
import { MODELS } from "../http/models"
import { requireBound, type Binder } from "./boundSession"

export type SubmissionSchedule = { convocationState: string; processState: string; startsOn: string; dueOn: string }
export type KeyedRevision = { id: string; number: number; submittedBy: string }
export type LatestRevision = { id: string; number: number; correctionStage: string | null; correctionDestination?: string | null }
export type LockedSubmission = { id: string; state: string; version: number; started?: boolean }
export type Verification = { verifiedBy: string; verifiedAt: number; snapshot: unknown; originRevisionId?: string }
export type FinalRevision = { id: string; number: number; fingerprint: string; approvalId: string }

export type RevisionRow = {
  id: string
  syllabusId: string
  previousId: string | null
  number: number
  key: string
  version: number
  snapshot: PhpRecord
  fingerprint: string
  submittedBy: string
  submittedAt: number
}

export type LibrarySubmissionRow = { revisionId: string; verifiedBy: string | null; verifiedAt: number | null; inherited: boolean; originRevisionId?: string | null }

export interface SubmissionTx extends SignatureTx {
  exports: ExportRequestTx
  notifications: NotificationScope
  coordinatorsForCareer(careerId: string): Promise<string[]>
  lockSyllabus(id: string): Promise<LockedSubmission | null>
  revisionByKey(syllabusId: string, key: string): Promise<KeyedRevision | null>
  lockLatestRevision(syllabusId: string): Promise<LatestRevision | null>
  snapshot(syllabusId: string): Promise<PhpRecord>
  createRevision(row: RevisionRow): Promise<void>
  lastVerification(syllabusId: string): Promise<Verification | null>
  createLibrarySubmission(row: LibrarySubmissionRow): Promise<void>
  markSubmitted(syllabusId: string, version: number, now: number): Promise<void>
  finalRevision(syllabusId: string): Promise<FinalRevision | null>
  markApproved(syllabusId: string, version: number): Promise<void>
}

export interface SubmissionStore {
  syllabus(id: string, userId: string): Promise<DetailSyllabus | null>
  schedule(syllabusId: string): Promise<SubmissionSchedule | null>
  revisionByKey(syllabusId: string, key: string): Promise<KeyedRevision | null>
  signed(syllabusId: string, role: string): Promise<boolean>
  finalRevision(syllabusId: string): Promise<FinalRevision | null>
  snapshot(syllabusId: string): Promise<PhpRecord>
  userName(id: string): Promise<string>
  transaction<T>(work: (tx: SubmissionTx) => Promise<T>): Promise<T>
}

export type SubmissionDeps = {
  bridge: BridgeDeps
  store: SubmissionStore
  validate: (request: Request, syllabusId: string) => Promise<number | Response>
  payload: (request: Request, session: AppSession, syllabusId: string) => Promise<PhpRecord>
  settings: () => SignatureSettings
  verify?: Verifier
  today: () => string
  now: () => number
  newId: () => string
}

export function defaultSubmissionDeps(prisma: PrismaService): SubmissionDeps {
  return {
    bridge: defaultBridgeDeps(),
    ...createSubmissionDeps(prisma),
    settings: () => signatureSettings(),
    today: institutionToday,
    now: () => Math.floor(Date.now() / 1000),
    newId: uuid7,
  }
}

const TEACHER = "docente"
const SUBMIT_STATES = ["borrador", "correccion_solicitada", "en_revision"]
const CONFLICT = "El borrador cambió en otra sesión. Recarga antes de continuar."

class Rejected extends Error {
  constructor(readonly response: Response) {
    super("rejected")
  }
}

function reject(attribute: string, message: string): never {
  throw new Rejected(validationError({ [attribute]: [message] }))
}

function conflict(request: Request, version: number): never {
  throw new Rejected(
    expectsJson(request)
      ? apiJson({ message: CONFLICT, code: "conflicto_version_borrador", version_bloqueo_actual: version }, 409)
      : apiJson({ message: CONFLICT }, 409),
  )
}

function maySubmit(session: AppSession, syllabus: DetailSyllabus): boolean {
  return (
    hasRole(session, ROLE_TEACHER) &&
    session.activeRole?.careerId === syllabus.careerId &&
    syllabus.currentTeacher &&
    isRunning(syllabus) &&
    (SUBMIT_STATES.includes(syllabus.state) || editableState(syllabus.state, syllabus.started === true))
  )
}

function slashDate(day: string): string {
  const [year, month, date] = day.split("-")
  return `${date}/${month}/${year}`
}

function assertOpen(schedule: SubmissionSchedule, today: string): void {
  if (schedule.processState === "pausado") reject("deadline", "El proceso institucional está en pausa. Podrá enviar cuando Administración lo reanude.")
  if (schedule.processState === "cerrado") reject("deadline", "El proceso institucional ya se cerró y no admite más envíos.")
  if (today < schedule.startsOn) reject("deadline", `El proceso de sílabos todavía no inicia; podrá enviar a partir del ${slashDate(schedule.startsOn)}.`)
  if (today > schedule.dueOn) reject("deadline", `El plazo de entrega venció el ${slashDate(schedule.dueOn)}. Pida una prórroga a Administración.`)
}

async function assertSubmittable(original: Request, syllabus: DetailSyllabus, expected: number, deps: SubmissionDeps): Promise<void> {
  if (!editableState(syllabus.state, syllabus.started === true)) reject("syllabus", "El expediente no está listo para envío.")
  const schedule = await deps.store.schedule(syllabus.id)
  if (schedule === null) throw new Missing(MODELS.convocation)
  assertOpen(schedule, deps.today())
  if (syllabus.version !== expected) conflict(original, syllabus.version)
}

function assertPrintable(snapshot: PhpRecord): void {
  if (!isPhpArray(snapshot.word_document)) reject("syllabus", "La plantilla todavía no tiene su documento. Avise a Administración.")
}

export type SubmissionBound = { session: AppSession; syllabus: DetailSyllabus }

export function submissionBinder(syllabusId: string, deps: Pick<SubmissionDeps, "store">): Binder<DetailSyllabus> {
  return async (user) => {
    const syllabus = isUuid(syllabusId) ? await deps.store.syllabus(syllabusId, user.id) : null
    return syllabus === null ? modelNotFound(MODELS.syllabus, syllabusId) : syllabus
  }
}

async function bound(request: Request, syllabusId: string, deps: SubmissionDeps): Promise<SubmissionBound | Response> {
  const auth = await requireBound(request, submissionBinder(syllabusId, deps), deps.bridge)
  if (auth instanceof Response) return auth
  return { session: auth.session, syllabus: auth.bound }
}

async function settled(original: Request, deps: SubmissionDeps, work: () => Promise<Response>): Promise<Response> {
  try {
    return await work()
  } catch (error) {
    if (error instanceof Rejected) return error.response
    if (error instanceof TemplateValidationError) return validationError(error.errors)
    if (error instanceof SignatureRejected) return validationError({ signature: [error.message] })
    if (error instanceof HttpFailure) return error.response
    throw error
  }
}

function bibliographyAnswers(snapshot: PhpRecord): PhpRecord[] {
  const keys = list(snapshotDefinition(snapshot).library_sections ?? [])
  const answers: PhpRecord[] = []
  for (const section of list(snapshot.sections ?? [])) {
    if (!isPhpArray(section) || !keys.includes(record(section).key ?? null)) continue
    for (const field of list(isPhpArray(record(section).fields) ? record(section).fields : [])) {
      if (!isPhpArray(field) || record(field).quien_llena === "institucional") continue
      answers.push({ section: record(section).key ?? null, field: record(field).key ?? null, value: record(field).value ?? null })
    }
  }
  return answers
}

async function unchangedVerification(tx: SubmissionTx, syllabusId: string, snapshot: PhpRecord): Promise<Verification | null> {
  const verified = await tx.lastVerification(syllabusId)
  if (verified === null) return null
  return canonicalHash(bibliographyAnswers(record(verified.snapshot))) === canonicalHash(bibliographyAnswers(snapshot)) ? verified : null
}

async function sent(request: Request, session: AppSession, syllabusId: string, number: number, deps: SubmissionDeps): Promise<Response> {
  return apiJson({ message: `Revisión ${number} enviada.`, syllabus: await deps.payload(request, session, syllabusId) })
}

async function versionInput(request: Request, schema: z.ZodType): Promise<{ input: PhpArray; errors: Record<string, string[]> | null }> {
  const input: PhpArray = await requestInput(request)
  return { input, errors: (await validateSchema(schema, input)).errors }
}

export async function submissionStatement(request: Request, syllabusId: string, deps: SubmissionDeps): Promise<Response> {
  const auth = await bound(request.clone(), syllabusId, deps)
  if (auth instanceof Response) return auth
  return submissionStatementFor(request, auth, deps)
}

export async function submissionStatementFor(request: Request, auth: SubmissionBound, deps: SubmissionDeps): Promise<Response> {
  const original = request.clone()
  if (!maySubmit(auth.session, auth.syllabus)) return forbidden()
  const { input, errors } = await versionInput(request, lockVersionSchema)
  if (errors !== null) return validationError(errors)
  return settled(original, deps, async () => {
    if (auth.syllabus.state === "en_revision") {
      if (auth.syllabus.version !== phpIntCast(input.version_bloqueo)) conflict(original, auth.syllabus.version)
      const revision = await deps.store.finalRevision(auth.syllabus.id)
      if (revision === null) reject("syllabus", "El sílabo todavía no está listo para la firma final.")
      return apiJson({ statement: signingStatement(auth.syllabus.id, TEACHER, revision.fingerprint), required: true })
    }
    await assertSubmittable(original, auth.syllabus, phpIntCast(input.version_bloqueo), deps)
    const snapshot = await deps.store.snapshot(auth.syllabus.id)
    return apiJson({
      statement: signingStatement(auth.syllabus.id, TEACHER, canonicalHash(snapshot)),
      required: !(await deps.store.signed(auth.syllabus.id, TEACHER)),
    })
  })
}

export async function submitSyllabus(request: Request, syllabusId: string, deps: SubmissionDeps): Promise<Response> {
  const auth = await bound(request.clone(), syllabusId, deps)
  if (auth instanceof Response) return auth
  return submitSyllabusFor(request, auth, deps)
}

export async function submitSyllabusFor(request: Request, auth: SubmissionBound, deps: SubmissionDeps): Promise<Response> {
  const original = request.clone()
  const { session, syllabus } = auth
  if (!maySubmit(session, syllabus)) return forbidden()
  const { input, errors } = await versionInput(request, submissionSchema)
  if (errors !== null) return validationError(errors)
  const expected = phpIntCast(input.version_bloqueo)
  const key = input.idempotency_key as string
  return settled(original, deps, async () => {
    const signature = decisionSignatureFrom(input.signature)
    const replay = async (revision: KeyedRevision | null): Promise<KeyedRevision | null> => {
      if (revision !== null && revision.submittedBy !== session.user.id) throw new Rejected(aborted(403))
      return revision
    }
    const existing = await replay(await deps.store.revisionByKey(syllabus.id, key))
    if (existing !== null) return sent(original, session, syllabus.id, existing.number, deps)
    if (syllabus.state === "en_revision") {
      const actor = { id: session.user.id, name: await deps.store.userName(session.user.id) }
      await deps.store.transaction(async (tx) => {
        const locked = await tx.lockSyllabus(syllabus.id)
        if (locked === null) throw new Missing(MODELS.syllabus, syllabus.id)
        if (locked.version !== expected) conflict(original, locked.version)
        const revision = await tx.finalRevision(locked.id)
        if (locked.state !== "en_revision" || revision === null) reject("syllabus", "El sílabo todavía no está listo para la firma final.")
        await signDecision(tx, { revision: { ...revision, syllabusId: locked.id }, role: TEACHER, signature, actor, now: deps.now() }, deps.settings(), deps.verify)
        await tx.markApproved(locked.id, locked.version + 1)
        await requestExport(tx.exports, { revisionId: revision.id, syllabusId: locked.id, key: revision.approvalId, actor, now: deps.now(), newId: deps.newId })
      })
      return apiJson({ message: "Sílabo firmado y finalizado.", syllabus: await deps.payload(original, session, syllabus.id) })
    }
    await assertSubmittable(original, syllabus, expected, deps)
    assertPrintable(await deps.store.snapshot(syllabus.id))
    const blocking = await deps.validate(original, syllabus.id)
    if (blocking instanceof Response) throw new HttpFailure(blocking)
    if (blocking > 0) reject("validation", "Corrija los errores determinísticos antes de enviar.")
    const number = await deps.store.transaction(async (tx) => {
      const locked = await tx.lockSyllabus(syllabus.id)
      if (locked === null) throw new Missing(MODELS.syllabus, syllabus.id)
      const again = await replay(await tx.revisionByKey(locked.id, key))
      if (again !== null) return again.number
      if (locked.version !== expected) conflict(original, locked.version)
      if (!editableState(locked.state, locked.started === true)) reject("syllabus", "La transición de envío ya no está permitida.")
      const previous = await tx.lockLatestRevision(locked.id)
      const snapshot = await tx.snapshot(locked.id)
      assertPrintable(snapshot)
      const now = deps.now()
      const revision: RevisionRow = {
        id: deps.newId(),
        syllabusId: locked.id,
        previousId: previous?.id ?? null,
        number: previous === null ? 1 : previous.number + 1,
        key,
        version: locked.version,
        snapshot,
        fingerprint: canonicalHash(snapshot),
        submittedBy: session.user.id,
        submittedAt: now,
      }
      await tx.createRevision(revision)
      const carried = previous?.correctionStage !== "coordinacion" || previous.correctionDestination === "biblioteca"
        ? null
        : previous.correctionDestination === "coordinacion"
          ? await tx.lastVerification(locked.id)
          : await unchangedVerification(tx, locked.id, snapshot)
      await tx.createLibrarySubmission({ revisionId: revision.id, verifiedBy: carried?.verifiedBy ?? null, verifiedAt: carried?.verifiedAt ?? null, inherited: carried !== null, ...(carried?.originRevisionId ? { originRevisionId: carried.originRevisionId } : {}) })
      await tx.markSubmitted(locked.id, locked.version + 1, now)
      const event = previous?.correctionStage ? "silabo.reenviado_coordinacion" : "silabo.enviado"
      await scheduleWorkflowNotification(tx.notifications, {
        syllabusId: locked.id,
        eventType: event,
        deduplicationKey: `${event}:${revision.id}`,
        recipientIds: await tx.coordinatorsForCareer(syllabus.careerId),
        revisionNumber: revision.number,
      })
      return revision.number
    })
    return sent(original, session, syllabus.id, number, deps)
  })
}
