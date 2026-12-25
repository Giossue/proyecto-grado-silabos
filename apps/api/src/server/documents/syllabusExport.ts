import { MODELS } from "../http/models"
import { Missing } from "../http/failures"
import type { PhpRecord } from "../configuration/phpValues"
import { scheduleWorkflowNotification, type NotificationScope } from "../notifications/store"
import { signatureVariableRoles, signedDocumentVariables, type SignatureRecord, type SignedFacts } from "../syllabus/snapshotDocuments"
import { fingerprint, validateBundle, type DocumentBundle, type DocumentRenderInput, type RenderedDocument } from "./syllabusRenderer"
import { frontendUrl } from "../mail/config"
import { signatureQr, stampSignatures } from "./signatureStamp"
import { previewFolder, previewOwnerOf, syllabusFile, type PreviewOwner } from "./pdfCache"

export const EXPORT_DISK = "private"
export const NOT_APPROVED = "Solo una revisión aprobada puede generar documentos."
export const FOREIGN_REVISION = "La revisión no pertenece al expediente solicitado."
export const NO_LONGER_APPROVED = "La revisión dejó de estar aprobada."
export const OBJECT_MISMATCH = "El objeto privado existente no coincide con la exportación esperada."

export class ExportForbidden extends Error {}
export class ExportRejected extends Error {
  constructor(readonly errors: Record<string, string[]>) {
    super("rejected")
  }
}

export type ExportArtifactRow = { id: string; state: string; requestedBy: string }
export type ExportActor = { id: string }

export interface ExportRequestTx {
  existingArtifact(revisionId: string, key: string): Promise<ExportArtifactRow | null>
  lockSyllabus(syllabusId: string): Promise<boolean>
  lockRevision(revisionId: string): Promise<{ syllabusId: string; number: number } | null>
  approved(revisionId: string): Promise<boolean>
  insertArtifact(row: { id: string; revisionId: string; key: string; requestedBy: string; requestedAt: number }): Promise<void>
  dispatchExport(artifactId: string): void
}

export type ExportRequest = { revisionId: string; syllabusId: string; key: string; actor: ExportActor; now: number; newId: () => string }

export async function existingExport(lookup: Pick<ExportRequestTx, "existingArtifact">, revisionId: string, key: string, actorId: string): Promise<ExportArtifactRow | null> {
  const artifact = await lookup.existingArtifact(revisionId, key)
  if (artifact !== null && artifact.requestedBy !== actorId) throw new ExportForbidden()
  return artifact
}

export async function requestExport(tx: ExportRequestTx, request: ExportRequest): Promise<ExportArtifactRow> {
  if (!(await tx.lockSyllabus(request.syllabusId))) throw new Missing(MODELS.syllabus, request.syllabusId)
  const revision = await tx.lockRevision(request.revisionId)
  if (revision === null) throw new Missing(MODELS.revision, request.revisionId)
  if (revision.syllabusId !== request.syllabusId) throw new ExportRejected({ revision: [FOREIGN_REVISION] })
  const existing = await existingExport(tx, request.revisionId, request.key, request.actor.id)
  if (existing !== null) return existing
  if (!(await tx.approved(request.revisionId))) throw new ExportRejected({ revision: [NOT_APPROVED] })
  const id = request.newId()
  await tx.insertArtifact({ id, revisionId: request.revisionId, key: request.key, requestedBy: request.actor.id, requestedAt: request.now })
  tx.dispatchExport(id)
  return { id, state: "pendiente", requestedBy: request.actor.id }
}

export type ExportSubject = {
  artifactId: string
  requestedBy: string
  requestedAt: string
  syllabusId: string
  subject: string
  code: string
  period: string
  career: string
  parallel: string
  revision: { id: string; number: number; fingerprint: string; submittedAt: number }
  snapshot: PhpRecord
}

export type StoredObjectRow = { id: string; name: string; mime: string; size: number; fingerprint: string }
export type NewStoredObject = { id: string; disk: string; path: string; name: string; mime: string; size: number; fingerprint: string; classification: string; ownerId: string; storedAt: number }

export interface ExportJobTx {
  notifications: NotificationScope
  /** Falso si el sílabo volvió a borrador mientras se preparaba su PDF; se pregunta antes de bloquear la exportación. */
  stillApproved(id: string): Promise<boolean>
  lockArtifact(id: string): Promise<{ state: string; syllabusId: string; revisionNumber: number } | null>
  markRunning(id: string): Promise<void>
  complete(id: string, objectId: string, now: number): Promise<void>
  markFailed(id: string): Promise<void>
  teachersFor(syllabusId: string): Promise<string[]>
  administrators(): Promise<string[]>
}

export interface ExportJobStore {
  subject(artifactId: string): Promise<ExportSubject | null>
  approval(revisionId: string): Promise<{ approver: string; at: number } | null>
  signedFacts(syllabusId: string, revision: { id: string; number: number }): Promise<Pick<SignedFacts, "coordination" | "verification" | "delivery">>
  signatures(syllabusId: string, revisionId?: string): Promise<SignatureRecord[]>
  findObject(disk: string, path: string): Promise<StoredObjectRow | null>
  firstOrCreateObject(row: NewStoredObject): Promise<StoredObjectRow>
}

export type ExportJobDeps = {
  store: ExportJobStore
  transaction<T>(work: (tx: ExportJobTx) => Promise<T>): Promise<T>
  render(input: DocumentRenderInput): Promise<DocumentBundle>
  writeObject(disk: string, path: string, bytes: Buffer): Promise<void>
  removePreviews?(folder: string): Promise<void>
  now: () => number
  newId: () => string
}

function assertObjectMatches(object: StoredObjectRow, document: RenderedDocument): void {
  if (object.mime !== document.mime || object.size !== document.bytes.length || object.fingerprint !== fingerprint(document)) throw new Error(OBJECT_MISMATCH)
}

function ownerOf(subject: ExportSubject): PreviewOwner {
  return previewOwnerOf(subject.snapshot.academic_context) ?? { period: subject.period, faculty: "", career: subject.career, subject: subject.subject, parallel: subject.parallel }
}

async function persistObject(deps: ExportJobDeps, subject: ExportSubject, document: RenderedDocument): Promise<StoredObjectRow> {
  const base = `silabos/${syllabusFile(ownerOf(subject))}`
  const name = `silabo-revision-${subject.revision.number}.${document.extension}`
  for (let copy = 1; ; copy++) {
    const path = `${base}${copy === 1 ? "" : `-${copy}`}.pdf`
    const existing = await deps.store.findObject(EXPORT_DISK, path)
    if (existing === null || existing.name === name) return storeObject(deps, subject, document, path, existing)
  }
}

async function storeObject(deps: ExportJobDeps, subject: ExportSubject, document: RenderedDocument, path: string, existing: StoredObjectRow | null): Promise<StoredObjectRow> {
  const row: NewStoredObject = {
    id: deps.newId(),
    disk: EXPORT_DISK,
    path,
    name: `silabo-revision-${subject.revision.number}.${document.extension}`,
    mime: document.mime,
    size: document.bytes.length,
    fingerprint: fingerprint(document),
    classification: "syllabus_export",
    ownerId: subject.requestedBy,
    storedAt: deps.now(),
  }
  if (existing !== null && !document.reproducible) return existing
  if (existing !== null) assertObjectMatches(existing, document)
  await deps.writeObject(EXPORT_DISK, path, document.bytes)
  const object = await deps.store.firstOrCreateObject(row)
  assertObjectMatches(object, document)
  return object
}

/** El QR de cada firma ya hecha, en el lugar de su variable del Word; lo usan el PDF definitivo y las vistas previas. */
export async function signatureQrImages(snapshot: PhpRecord, signatures: readonly SignatureRecord[]): Promise<Record<string, Buffer>> {
  const baseUrl = frontendUrl()
  const images: Record<string, Buffer> = {}
  for (const [key, role] of Object.entries(signatureVariableRoles(snapshot))) {
    const signature = signatures.find((candidate) => candidate.role === role && typeof candidate.code === "string" && candidate.code !== "")
    if (signature?.code) images[key] = await signatureQr(baseUrl, signature.code)
  }
  return images
}

export async function generateSyllabusExport(artifactId: string, deps: ExportJobDeps): Promise<void> {
  const proceed = await deps.transaction(async (tx) => {
    const artifact = await tx.lockArtifact(artifactId)
    if (artifact === null || artifact.state === "completado") return false
    await tx.markRunning(artifactId)
    return true
  })
  if (!proceed) return
  const subject = await deps.store.subject(artifactId)
  if (subject === null) throw new Error(`No query results for model [App\\Modules\\Documents\\Infrastructure\\Persistence\\Models\\ExportArtifact] ${artifactId}`)
  const approval = await deps.store.approval(subject.revision.id)
  if (approval === null) throw new Error(NO_LONGER_APPROVED)
  const facts = await deps.store.signedFacts(subject.syllabusId, subject.revision)
  const signatures = await deps.store.signatures(subject.syllabusId, subject.revision.id)
  const snapshot = {
    ...subject.snapshot,
    template_variables: signedDocumentVariables(subject.snapshot, { ...facts, submittedAt: subject.revision.submittedAt, approval, signatures }),
  }
  const baseUrl = frontendUrl()
  const images = await signatureQrImages(subject.snapshot, signatures)
  const placedRoles = new Set(Object.values(signatureVariableRoles(subject.snapshot)))
  const bundle = await deps.render({
    images,
    subject: subject.subject,
    subjectCode: subject.code,
    academicPeriod: subject.period,
    revisionNumber: subject.revision.number,
    revisionFingerprint: subject.revision.fingerprint,
    generatedAt: subject.requestedAt,
    locale: "es-EC",
    snapshot,
  })
  await validateBundle(bundle)
  const unplaced = signatures.filter((signature) => !placedRoles.has(signature.role))
  const stamped = { ...bundle.pdf, bytes: await stampSignatures(bundle.pdf.bytes, unplaced, baseUrl) }
  const pdf = await persistObject(deps, subject, stamped)
  await deps.transaction(async (tx) => {
    const approved = await tx.stillApproved(artifactId)
    const locked = await tx.lockArtifact(artifactId)
    if (locked === null) throw new Error(`No query results for model [App\\Modules\\Documents\\Infrastructure\\Persistence\\Models\\ExportArtifact] ${artifactId}`)
    if (locked.state === "completado") return
    const now = deps.now()
    await tx.complete(artifactId, pdf.id, now)
    if (!approved) return
    await scheduleWorkflowNotification(tx.notifications, {
      syllabusId: subject.syllabusId,
      eventType: "silabo.aprobado",
      deduplicationKey: `silabo.aprobado:${subject.revision.id}`,
      recipientIds: await tx.teachersFor(subject.syllabusId),
      artifactId,
    })
  })
  if (deps.removePreviews !== undefined) await deps.removePreviews(previewFolder(ownerOf(subject))).catch(() => undefined)
}

export async function failSyllabusExport(artifactId: string, deps: Pick<ExportJobDeps, "transaction">): Promise<void> {
  await deps.transaction(async (tx) => {
    const approved = await tx.stillApproved(artifactId)
    const artifact = await tx.lockArtifact(artifactId)
    if (artifact === null || artifact.state === "completado") return
    await tx.markFailed(artifactId)
    if (!approved) return
    await scheduleWorkflowNotification(tx.notifications, {
      syllabusId: artifact.syllabusId,
      eventType: "documento.exportacion_fallida",
      deduplicationKey: `documento.exportacion_fallida:${artifactId}`,
      recipientIds: await tx.administrators(),
      artifactId,
    })
  })
}
