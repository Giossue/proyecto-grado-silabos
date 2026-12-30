import { createHash, randomUUID } from "node:crypto"
import { defaultBridgeDeps, requireSession } from "../auth/requireSession"
import type { AppSession, BridgeDeps } from "../auth/types"
import { pathName, stampOf, strSlug } from "../documents/slug"
import { supportDocumentsFolder } from "../documents/supportDocumentsFolder"
import { detectMimeType } from "../files/mimeType"
import { clientExtension, postMaxSize, postTooLarge, requestBody, type UploadedFile } from "../files/uploads"
import { Missing } from "../http/failures"
import { MODELS } from "../http/models"
import { apiJson, forbidden, jsonError, validationError } from "../http/responses"
import { modelNotFound, routeAllows, unmatchedRoute } from "../http/router"
import { storageWriter, type StorageWriter } from "../http/storageWriter"
import { sharedRateLimiter, throttle, type RateLimiter, type Throttle } from "../http/throttle"
import { uuid7 } from "../http/uuid7"
import { ROLE_ADMINISTRATOR, ROLE_COORDINATOR, ROLE_TEACHER } from "../identity/accountRules"
import { Rejected, settle } from "../syllabus/reviewDecisions"
import { activeCareerId, resolveCareerScope } from "./careerScope"
import { presentedDocument, type SupportDocumentType } from "./supportDocuments"
import { pdfOpens } from "./supportDocumentPdf"
import type { SupportDocumentStages } from "./supportDocumentStage"

export const SUPPORT_DISK = "private"
export const MAX_KILOBYTES = 5120

const UPLOADS_PER_MINUTE = 20
const FILE_NAME_CHARACTERS = 250
const PDF = "application/pdf"

const MESSAGES = {
  fileRequired: "Elija el archivo.",
  fileType: "Suba un PDF.",
  fileDamaged: "El PDF está dañado o incompleto y no se puede abrir. Descárguelo o expórtelo de nuevo y vuelva a subirlo.",
  fileMax: "El archivo no puede superar los 5 MB.",
  institutional: "La carga de este documento corresponde a Administración.",
  career: "La carga de este documento corresponde a cada carrera.",
  otherCareer: "La carrera activa cambió en otra pestaña. Recargue la página.",
  processing: "El documento se está procesando de nuevo.",
  processed: "El documento ya se procesó o está en espera.",
  notProcessed: "No se pudo procesar el documento. Inténtelo de nuevo.",
}

export type StoredObjectInput = {
  id: string
  disk: string
  path: string
  name: string
  mime: string
  size: number
  sha256: string
  classification: string
  ownerId: string | null
  storedAt: number
}

export type StoredFile = { disk: string; path: string }

export type SupportDocumentUpload = { objectId: string; uploadedBy: string; uploadedAt: number }
export type SupportDocumentInput = SupportDocumentUpload & { id: string; typeId: string; careerId: string | null }

export type ReadableDocument = { id: string; careerId: string | null; title: string; originalId: string; indexed: boolean; file: StoredFile & { name: string; mime: string } }

type LockedDocument = { id: string; objectId: string }

export interface SupportDocumentTx {
  lockType(id: string): Promise<SupportDocumentType | null>
  insertType(type: SupportDocumentType): Promise<void>
  updateType(type: SupportDocumentType): Promise<void>
  deleteType(id: string): Promise<void>
  typeDocuments(typeId: string): Promise<LockedDocument[]>
  lockDocument(typeId: string, careerId: string | null): Promise<LockedDocument | null>
  insertObject(row: StoredObjectInput): Promise<void>
  insertDocument(row: SupportDocumentInput): Promise<void>
  replaceFile(id: string, upload: SupportDocumentUpload): Promise<void>
  deleteDocuments(ids: string[]): Promise<void>
  objects(ids: string[]): Promise<StoredFile[]>
  deleteObjects(ids: string[]): Promise<void>
}

export interface SupportDocumentWriteStore {
  careerActive(careerId: string): Promise<boolean>
  careerNames(careerId: string): Promise<{ faculty: string; career: string }>
  type(id: string): Promise<SupportDocumentType | null>
  readable(id: string): Promise<ReadableDocument | null>
  transaction<T>(work: (tx: SupportDocumentTx, afterCommit: (callback: () => unknown) => void) => Promise<T>): Promise<T>
}

export type SupportDocumentWriteDeps = {
  bridge: BridgeDeps
  store: SupportDocumentWriteStore
  storage: StorageWriter
  limiter: RateLimiter
  now: () => number
  newDocumentId: () => string
  newObjectId: () => string
  dispatchOutline: (documentId: string, originalId: string) => Promise<unknown>
  opens: (pdf: Buffer) => Promise<boolean>
  stages: SupportDocumentStages
  maxPostSize: number
}

export function defaultSupportDocumentWriteDeps(store: SupportDocumentWriteStore, dispatchOutline: SupportDocumentWriteDeps["dispatchOutline"], stages: SupportDocumentStages): SupportDocumentWriteDeps {
  return {
    bridge: defaultBridgeDeps(),
    store,
    storage: storageWriter(),
    limiter: sharedRateLimiter(),
    now: () => Math.floor(Date.now() / 1000),
    newDocumentId: randomUUID,
    newObjectId: uuid7,
    dispatchOutline,
    opens: pdfOpens,
    stages,
    maxPostSize: postMaxSize(),
  }
}

const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

async function queueOutline(deps: SupportDocumentWriteDeps, documentId: string, originalId: string): Promise<boolean> {
  try {
    await deps.dispatchOutline(documentId, originalId)
    return true
  } catch (error) {
    console.warn("No se pudo encolar el índice del documento de apoyo.", { documento_apoyo_id: documentId, error: reasonOf(error) })
    return false
  }
}

export async function removeStoredFiles(storage: Pick<StorageWriter, "delete">, files: readonly StoredFile[]): Promise<void> {
  for (const { disk, path } of files) {
    try {
      await storage.delete(disk, path)
    } catch (error) {
      console.warn("No se pudo borrar un archivo de documentos de apoyo.", { ruta_archivo: path, error: reasonOf(error) })
    }
  }
}

function pdfOf(sent: unknown): UploadedFile | string {
  const file = typeof sent === "object" && sent !== null && Buffer.isBuffer((sent as UploadedFile).bytes) ? (sent as UploadedFile) : null
  if (file === null || (file.originalName === "" && file.bytes.length === 0)) return MESSAGES.fileRequired
  if (clientExtension(file.originalName).toLowerCase() !== "pdf" || detectMimeType(file.bytes) !== PDF) return MESSAGES.fileType
  return file.bytes.length / 1024 > MAX_KILOBYTES ? MESSAGES.fileMax : file
}

const iso8601 = (seconds: number): string => `${new Date(seconds * 1000).toISOString().slice(0, 19)}+00:00`

type Owner = (session: AppSession, deps: SupportDocumentWriteDeps) => Promise<string | null | Response>

const careerOwner =
  (request: Request, requestedCareerId: string | null): Owner =>
  async (session, deps) => {
    const careerId = await resolveCareerScope(session, requestedCareerId, activeCareerId((id) => deps.store.careerActive(id)), () => jsonError(403, ""))
    if (careerId instanceof Response || requestedCareerId !== null) return careerId
    return new URL(request.url).searchParams.get("career") === careerId ? careerId : jsonError(409, MESSAGES.otherCareer)
  }

const institutionOwner: Owner = async (session) => (session.user.active && session.activeRole?.role === ROLE_ADMINISTRATOR ? null : forbidden())

const refusedOwner = (type: SupportDocumentType, careerId: string | null): Response | null =>
  type.institutional === (careerId === null) ? null : jsonError(403, type.institutional ? MESSAGES.institutional : MESSAGES.career)

async function ownedType(session: AppSession, typeId: string, deps: SupportDocumentWriteDeps, owner: Owner): Promise<{ careerId: string | null; type: SupportDocumentType } | Response> {
  const careerId = await owner(session, deps)
  if (careerId instanceof Response) return careerId
  const type = await deps.store.type(typeId)
  if (type === null) return modelNotFound(MODELS.supportDocumentType, typeId)
  return refusedOwner(type, careerId) ?? { careerId, type }
}

async function upload(request: Request, typeId: string, deps: SupportDocumentWriteDeps, owner: Owner): Promise<Response> {
  const tooLarge = postTooLarge(request, deps.maxPostSize)
  if (tooLarge !== null) return tooLarge
  if (!routeAllows(request)) return unmatchedRoute(request)
  const original = request.clone()
  const sent = request.clone()
  let gate: Throttle | null = null
  const finish = (response: Response) => gate?.decorate(response) ?? response
  const session = await requireSession(
    request,
    {
      verified: true,
      activeRole: "required",
      afterAuthentication: async (user) => {
        gate = throttle(deps.limiter, { key: `throttle:${UPLOADS_PER_MINUTE},1:${user.id}`, maxAttempts: UPLOADS_PER_MINUTE, decaySeconds: 60 }, deps.bridge.now)
        return gate.hit()
      },
    },
    deps.bridge,
  )
  if (session instanceof Response) return finish(session)
  const owned = await ownedType(session, typeId, deps, owner)
  if (owned instanceof Response) return finish(owned)
  const { careerId, type } = owned
  const file = pdfOf((await requestBody(sent)).files.file)
  if (typeof file === "string") return finish(validationError({ file: [file] }))
  if (!(await deps.opens(file.bytes))) return finish(validationError({ file: [MESSAGES.fileDamaged] }))

  const now = deps.now()
  const objectId = deps.newObjectId()
  const folder = supportDocumentsFolder(careerId === null ? null : await deps.store.careerNames(careerId))
  const path = `${folder}/${pathName(type.name, "documento")}/${stampOf(now)}-${objectId.slice(-6)}.pdf`
  const name = [...file.originalName].slice(0, FILE_NAME_CHARACTERS).join("")
  const size = file.bytes.length
  await deps.storage.put(SUPPORT_DISK, path, file.bytes)
  let committed = false

  return finish(
    await settle(original, deps, async () => {
      let saved: { id: string; created: boolean }
      try {
        saved = await deps.store.transaction(async (tx, afterCommit) => {
          const locked = await tx.lockType(typeId)
          if (locked === null) throw new Missing(MODELS.supportDocumentType, typeId)
          const refused = refusedOwner(locked, careerId)
          if (refused !== null) throw new Rejected(refused)
          const current = await tx.lockDocument(typeId, careerId)
          const replaced = current === null ? [] : await tx.objects([current.objectId])
          const uploaded = { objectId, uploadedBy: session.user.id, uploadedAt: now }
          const id = current?.id ?? deps.newDocumentId()
          await tx.insertObject({
            id: objectId,
            disk: SUPPORT_DISK,
            path,
            name,
            mime: PDF,
            size,
            sha256: createHash("sha256").update(file.bytes).digest("hex"),
            classification: "documento_apoyo",
            ownerId: session.user.id,
            storedAt: now,
          })
          if (current === null) await tx.insertDocument({ id, typeId, careerId, ...uploaded })
          else {
            await tx.replaceFile(id, uploaded)
            await tx.deleteObjects([current.objectId])
          }
          afterCommit(async () => {
            committed = true
            await removeStoredFiles(deps.storage, replaced)
            await queueOutline(deps, id, objectId)
          })
          return { id, created: current === null }
        })
      } catch (error) {
        if (!committed) await removeStoredFiles(deps.storage, [{ disk: SUPPORT_DISK, path }])
        throw error
      }
      const document = { id: saved.id, originalId: objectId, indexed: false, fileName: name, size, uploadedAt: iso8601(now) }
      const [stage] = await deps.stages([document])
      return apiJson({ message: saved.created ? "Documento subido." : "Documento actualizado.", document: presentedDocument(type, document, stage) }, saved.created ? 201 : 200)
    }),
  )
}

export function uploadCareerDocument(request: Request, typeId: string, deps: SupportDocumentWriteDeps, requestedCareerId: string | null = null): Promise<Response> {
  return upload(request, typeId, deps, careerOwner(request, requestedCareerId))
}

export function uploadInstitutionalDocument(request: Request, typeId: string, deps: SupportDocumentWriteDeps): Promise<Response> {
  return upload(request, typeId, deps, institutionOwner)
}

async function destroy(request: Request, typeId: string, deps: SupportDocumentWriteDeps, owner: Owner): Promise<Response> {
  if (!routeAllows(request)) return unmatchedRoute(request)
  const original = request.clone()
  const session = await requireSession(request, { verified: true, activeRole: "required" }, deps.bridge)
  if (session instanceof Response) return session
  const owned = await ownedType(session, typeId, deps, owner)
  if (owned instanceof Response) return owned
  return settle(original, deps, async () => {
    await deps.store.transaction(async (tx, afterCommit) => {
      const locked = await tx.lockDocument(typeId, owned.careerId)
      if (locked === null) throw new Missing(MODELS.supportDocument, typeId)
      const files = await tx.objects([locked.objectId])
      await tx.deleteDocuments([locked.id])
      await tx.deleteObjects([locked.objectId])
      afterCommit(() => removeStoredFiles(deps.storage, files))
    })
    return apiJson({ message: "Documento eliminado." })
  })
}

export function destroyCareerDocument(request: Request, typeId: string, deps: SupportDocumentWriteDeps, requestedCareerId: string | null = null): Promise<Response> {
  return destroy(request, typeId, deps, careerOwner(request, requestedCareerId))
}

export function destroyInstitutionalDocument(request: Request, typeId: string, deps: SupportDocumentWriteDeps): Promise<Response> {
  return destroy(request, typeId, deps, institutionOwner)
}

export async function processSupportDocument(request: Request, documentId: string, deps: SupportDocumentWriteDeps): Promise<Response> {
  if (!routeAllows(request)) return unmatchedRoute(request)
  const session = await requireSession(request, { verified: true, activeRole: "required" }, deps.bridge)
  if (session instanceof Response) return session
  const document = await deps.store.readable(documentId)
  if (document === null) return modelNotFound(MODELS.supportDocument, documentId)
  const refused = (await refusedReader(session, deps, document.careerId)) ?? refusedUploader(session, document.careerId)
  if (refused !== null) return refused
  const stageNow = async () => (await deps.stages([document]))[0]
  const stage = await stageNow()
  if (stage !== "sin_lectura") return apiJson({ message: MESSAGES.processed, stage })
  if (!(await queueOutline(deps, document.id, document.originalId))) return jsonError(503, MESSAGES.notProcessed)
  return apiJson({ message: MESSAGES.processing, stage: await stageNow() })
}

function refusedUploader({ activeRole: role }: AppSession, careerId: string | null): Response | null {
  if (role?.role === ROLE_ADMINISTRATOR) return null
  if (role?.role !== ROLE_COORDINATOR) return jsonError(403, "")
  return careerId === null ? jsonError(403, MESSAGES.institutional) : null
}

const VIEW_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store, private",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), geolocation=(), microphone=()",
  "Content-Security-Policy": "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  "Cross-Origin-Resource-Policy": "same-origin",
}

async function refusedReader({ user, activeRole: role }: AppSession, deps: SupportDocumentWriteDeps, careerId: string | null): Promise<Response | null> {
  if (role?.role === ROLE_ADMINISTRATOR) return user.active && (careerId === null || (await deps.store.careerActive(careerId))) ? null : jsonError(403, "")
  if (role === null || ![ROLE_COORDINATOR, ROLE_TEACHER].includes(role.role) || role.careerId === null || !(await deps.store.careerActive(role.careerId))) return jsonError(403, "")
  return careerId === null || careerId === role.careerId ? null : jsonError(404, "")
}

async function readableFile(request: Request, documentId: string, deps: SupportDocumentWriteDeps): Promise<{ document: ReadableDocument; bytes: Buffer } | Response> {
  if (!routeAllows(request)) return unmatchedRoute(request)
  const session = await requireSession(request, { verified: true, activeRole: "required" }, deps.bridge)
  if (session instanceof Response) return session
  const document = await deps.store.readable(documentId)
  if (document === null) return modelNotFound(MODELS.supportDocument, documentId)
  const refused = await refusedReader(session, deps, document.careerId)
  if (refused !== null) return refused
  const { disk, path } = document.file
  return (await deps.storage.exists(disk, path)) ? { document, bytes: await deps.storage.get(disk, path) } : jsonError(404, "No se encontró el archivo.")
}

function attachment(name: string): string {
  const dot = name.lastIndexOf(".")
  const extension = dot > 0 ? name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "") : ""
  const fallback = `${strSlug(dot > 0 ? name.slice(0, dot) : name) || "documento"}${extension === "" ? "" : `.${extension}`}`
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`
}

const fileResponse = (bytes: Buffer, mime: string, disposition: string): Response =>
  new Response(new Uint8Array(bytes), { status: 200, headers: { ...VIEW_HEADERS, "Content-Type": mime, "Content-Length": String(bytes.length), "Content-Disposition": disposition } })

export async function downloadSupportDocument(request: Request, documentId: string, deps: SupportDocumentWriteDeps): Promise<Response> {
  const found = await readableFile(request, documentId, deps)
  return found instanceof Response ? found : fileResponse(found.bytes, found.document.file.mime || "application/octet-stream", attachment(found.document.file.name))
}

export async function viewSupportDocument(request: Request, documentId: string, deps: SupportDocumentWriteDeps): Promise<Response> {
  const found = await readableFile(request, documentId, deps)
  return found instanceof Response ? found : fileResponse(found.bytes, PDF, `inline; filename=${strSlug(found.document.title) || "documento"}.pdf`)
}
