import { MODELS } from "../http/models"
import { createHash, randomUUID } from "node:crypto"
import { defaultBridgeDeps, requireSession } from "../auth/requireSession"
import type { BridgeDeps, AppSession } from "../auth/types"
import { pathName, strSlug } from "../documents/slug"
import { clientExtension, requestBody, postMaxSize, postTooLarge, type UploadedFile } from "../files/uploads"
import { detectMimeType, guessExtension } from "../files/mimeType"
import { isPhpArray, requestInput, type PhpArray, type PhpValue } from "../http/input"
import { jsonError, apiJson, validationError } from "../http/responses"
import { phpDirname, storageWriter, type StorageWriter } from "../http/storageWriter"
import { sharedRateLimiter, throttle, type RateLimiter, type Throttle } from "../http/throttle"
import { uuid7 } from "../http/uuid7"
import { Missing, settle } from "../syllabus/reviewDecisions"
import { unmatchedRoute, modelNotFound, routeAllows } from "../http/router"
import { dispatchSupportDocumentOutline } from "./supportDocumentOutlineJob"
import { ROLE_ADMINISTRATOR } from "../identity/accountRules"
import { activeCareerId, resolveCareerScope } from "./careerScope"

export const SUPPORT_DISK = "private"
export const MAX_KILOBYTES = 20480
export const EXTENSIONS = ["pdf", "doc", "docx"]
export const VIEW_PENDING = "pendiente"
export const VIEW_READY = "lista"
export const VIEW_NONE = "sin_vista"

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

export type SupportDocumentInput = {
  id: string
  careerId: string
  title: string
  objectId: string
  previewId: string | null
  view: string
  uploadedBy: string
  uploadedAt: number
}

export type StoredFile = { disk: string; path: string }

export type SupportDocumentChanges = {
  title: string
  uploadedBy: string
  uploadedAt: number
  file?: { objectId: string; previewId: string | null; view: string }
}

export type OriginalFile = StoredFile & { name: string; mime: string }

export type ReadableDocument = { id: string; careerId: string; title: string; view: string; preview: StoredFile | null; original: OriginalFile | null }

export interface SupportDocumentTx {
  insertObject(row: StoredObjectInput): Promise<void>
  insertDocument(row: SupportDocumentInput): Promise<void>
  lockDocument(id: string): Promise<{ id: string; careerId: string; objectId: string; previewId: string | null } | null>
  objects(ids: string[]): Promise<StoredFile[]>
  updateDocument(id: string, changes: SupportDocumentChanges): Promise<void>
  setAiReading(id: string, readable: boolean): Promise<void>
  deleteDocument(id: string): Promise<void>
  deleteObjects(ids: string[]): Promise<void>
}

export interface SupportDocumentWriteStore {
  careerActive(careerId: string): Promise<boolean>
  documentCareer(id: string): Promise<string | null>
  careerNames(careerId: string): Promise<{ faculty: string; career: string }>
  documentFolder(id: string): Promise<string | null>
  storedPaths(prefix: string): Promise<string[]>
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
  dispatchView: (documentId: string, originalId: string) => Promise<unknown>
  dispatchText: (documentId: string, originalId: string) => Promise<unknown>
  dispatchOutline: (documentId: string, originalId: string) => Promise<unknown>
  maxPostSize: number
}

/** Reading the text is a later extra: if it cannot be queued, the document is still saved. */
export async function queueSupportDocumentText(dispatchText: SupportDocumentWriteDeps["dispatchText"], documentId: string, originalId: string): Promise<void> {
  try {
    await dispatchText(documentId, originalId)
  } catch (error) {
    console.warn("No se pudo encolar la lectura del texto del documento de apoyo.", { documento_apoyo_id: documentId, error: error instanceof Error ? error.message : String(error) })
  }
}

export async function queueSupportDocumentOutline(dispatchOutline: SupportDocumentWriteDeps["dispatchOutline"], documentId: string, originalId: string): Promise<void> {
  try {
    await dispatchOutline(documentId, originalId)
  } catch (error) {
    console.warn("No se pudo encolar el índice del documento de apoyo.", { documento_apoyo_id: documentId, error: error instanceof Error ? error.message : String(error) })
  }
}

export function defaultSupportDocumentWriteDeps(
  store: SupportDocumentWriteStore,
  dispatchView: SupportDocumentWriteDeps["dispatchView"],
  dispatchText: SupportDocumentWriteDeps["dispatchText"],
  dispatchOutline: SupportDocumentWriteDeps["dispatchOutline"] = dispatchSupportDocumentOutline,
): SupportDocumentWriteDeps {
  return {
    bridge: defaultBridgeDeps(),
    store,
    storage: storageWriter(),
    limiter: sharedRateLimiter(),
    now: () => Math.floor(Date.now() / 1000),
    newDocumentId: randomUUID,
    newObjectId: uuid7,
    dispatchView,
    dispatchText,
    dispatchOutline,
    maxPostSize: postMaxSize(),
  }
}

const MESSAGES = {
  titleRequired: "Escriba el nombre del documento.",
  titleString: "El campo nombre debe ser una cadena de texto.",
  titleMax: "El nombre no puede pasar de 180 caracteres.",
  fileRequired: "Elija el archivo.",
  fileFile: "El campo archivo debe ser un archivo.",
  fileType: "Use un PDF o un Word.",
  fileMax: "El archivo no puede superar los 20 MB.",
}

const PHP_EXTENSIONS = ["php", "php3", "php4", "php5", "php7", "php8", "phtml", "phar"]

const WIDE_RANGES: [number, number][] = [
  [0x1100, 0x115f],
  [0x2e80, 0x303e],
  [0x3041, 0x33ff],
  [0x3400, 0x4dbf],
  [0x4e00, 0x9fff],
  [0xa000, 0xa4cf],
  [0xac00, 0xd7a3],
  [0xf900, 0xfaff],
  [0xfe30, 0xfe4f],
  [0xff00, 0xff60],
  [0xffe0, 0xffe6],
  [0x20000, 0x2fffd],
  [0x30000, 0x3fffd],
]

function charWidth(character: string): number {
  const code = character.codePointAt(0) ?? 0
  return WIDE_RANGES.some(([from, to]) => code >= from && code <= to) ? 2 : 1
}

export function strLimit(value: string, limit: number): string {
  const characters = [...value]
  if (characters.reduce((sum, character) => sum + charWidth(character), 0) <= limit) return value
  let width = 0
  let result = ""
  for (const character of characters) {
    const next = charWidth(character)
    if (width + next > limit) break
    width += next
    result += character
  }
  return result.replace(/[ \t\n\r\0\x0B]+$/, "")
}

function isUploadedFile(value: PhpValue | UploadedFile | undefined): value is UploadedFile {
  return typeof value === "object" && value !== null && "bytes" in value && Buffer.isBuffer((value as UploadedFile).bytes)
}

function phpFilled(value: PhpValue | UploadedFile | undefined): boolean {
  if (value === undefined || value === null) return false
  if (typeof value === "string") return value.trim() !== ""
  if (isUploadedFile(value)) return value.originalName !== "" || value.bytes.length > 0
  if (isPhpArray(value)) return Object.keys(value).length > 0
  return true
}

function stringLength(value: PhpValue): number {
  if (typeof value === "string") return [...value].length
  if (isPhpArray(value)) return Object.keys(value).length
  return [...String(value === true ? "1" : value === false ? "" : value)].length
}

function add(errors: Record<string, string[]>, key: string, message: string): void {
  errors[key] ??= []
  if (!errors[key].includes(message)) errors[key].push(message)
}

function normalizedTitle(value: PhpValue | undefined): PhpValue | undefined {
  return typeof value === "string" ? value.replace(/[\t\n\x0B\f\r\x85\u180E\p{Z}]+/gu, " ").replace(/^[ \t\n\r\0\x0B]+|[ \t\n\r\0\x0B]+$/g, "") : value
}

function validateTitle(title: PhpValue | undefined, errors: Record<string, string[]>): void {
  if (!phpFilled(title)) return add(errors, "title", MESSAGES.titleRequired)
  if (typeof title !== "string") add(errors, "title", MESSAGES.titleString)
  if (stringLength(title as PhpValue) > 180) add(errors, "title", MESSAGES.titleMax)
}

export function validateFile(file: PhpValue | UploadedFile | undefined, errors: Record<string, string[]>): UploadedFile | null {
  if (!phpFilled(file)) {
    add(errors, "file", MESSAGES.fileRequired)
    return null
  }
  if (!isUploadedFile(file)) {
    add(errors, "file", MESSAGES.fileFile)
    add(errors, "file", MESSAGES.fileType)
    add(errors, "file", MESSAGES.fileType)
    if (stringLength(file as PhpValue) > MAX_KILOBYTES) add(errors, "file", MESSAGES.fileMax)
    return null
  }
  const extension = clientExtension(file.originalName).toLowerCase()
  if (!EXTENSIONS.includes(extension)) add(errors, "file", MESSAGES.fileType)
  const guessed = guessExtension(detectMimeType(file.bytes))
  if (PHP_EXTENSIONS.includes(extension) || guessed === null || !EXTENSIONS.includes(guessed)) add(errors, "file", MESSAGES.fileType)
  if (file.bytes.length / 1024 > MAX_KILOBYTES) add(errors, "file", MESSAGES.fileMax)
  return file
}

function readBody(request: Request): Promise<{ input: PhpArray; files: Record<string, UploadedFile | null> }> {
  return requestBody(request)
}

function managedCareer(session: AppSession, deps: SupportDocumentWriteDeps, requestedCareerId: string | null): Promise<string | Response> {
  return resolveCareerScope(session, requestedCareerId, activeCareerId((id) => deps.store.careerActive(id)), () => jsonError(403, ""))
}

async function readableCareer(session: AppSession, deps: SupportDocumentWriteDeps, documentCareer: string): Promise<string | null> {
  const role = session.activeRole
  if (role === null) return null
  if (role.role === ROLE_ADMINISTRATOR) return session.user.active && (await deps.store.careerActive(documentCareer)) ? documentCareer : null
  if (!["coordinador", "docente"].includes(role.role) || role.careerId === null || !(await deps.store.careerActive(role.careerId))) return null
  return role.careerId
}

function iso8601(seconds: number): string {
  return `${new Date(seconds * 1000).toISOString().slice(0, 19)}+00:00`
}

function throttled(deps: SupportDocumentWriteDeps, limit: number | null): { gate: () => Throttle | null; requirements: Parameters<typeof requireSession>[1] } {
  let gate: Throttle | null = null
  return {
    gate: () => gate,
    requirements: {
      verified: true,
      activeRole: "required",
      afterAuthentication:
        limit === null
          ? undefined
          : async (user) => {
              gate = throttle(deps.limiter, { key: `throttle:${limit},1:${user.id}`, maxAttempts: limit, decaySeconds: 60 }, deps.bridge.now)
              return gate.hit()
            },
    },
  }
}

function storedOriginal(upload: UploadedFile, objectId: string, path: string, ownerId: string, now: number): StoredObjectInput {
  return {
    id: objectId,
    disk: SUPPORT_DISK,
    path,
    name: strLimit(upload.originalName, 250),
    mime: detectMimeType(upload.bytes),
    size: upload.bytes.length,
    sha256: createHash("sha256").update(upload.bytes).digest("hex"),
    classification: "documento_apoyo",
    ownerId,
    storedAt: now,
  }
}

async function documentFolder(deps: SupportDocumentWriteDeps, careerId: string, title: string, own: string | null): Promise<string> {
  const names = await deps.store.careerNames(careerId)
  const parent = `documentos-apoyo/${pathName(names.faculty, "facultad")}/${pathName(names.career, "carrera")}`
  const taken = new Set((await deps.store.storedPaths(`${parent}/`)).map((stored) => stored.slice(parent.length + 1).split("/")[0]))
  const base = pathName(title, "documento")
  for (let copy = 1; ; copy++) {
    const name = copy === 1 ? base : `${base}-${copy}`
    if (!taken.has(name) || `${parent}/${name}` === own) return `${parent}/${name}`
  }
}

async function freeOriginal(deps: SupportDocumentWriteDeps, folder: string, extension: string): Promise<string> {
  const taken = new Set(await deps.store.storedPaths(`${folder}/`))
  for (let copy = 1; ; copy++) {
    const candidate = `${folder}/${copy === 1 ? "original" : `original-${copy}`}.${extension}`
    if (!taken.has(candidate)) return candidate
  }
}

export async function storeSupportDocument(request: Request, deps: SupportDocumentWriteDeps, requestedCareerId: string | null = null): Promise<Response> {
  const tooLarge = postTooLarge(request, deps.maxPostSize)
  if (tooLarge !== null) return tooLarge
  const body = await readBody(request.clone())
  const { gate, requirements } = throttled(deps, 20)
  const finish = (response: Response) => gate()?.decorate(response) ?? response
  const session = await requireSession(request, requirements, deps.bridge)
  if (session instanceof Response) return finish(session)

  const title = normalizedTitle(body.input.title)
  const errors: Record<string, string[]> = {}
  validateTitle(title, errors)
  const file = validateFile(body.files.file !== undefined ? body.files.file : body.input.file, errors)
  if (errors.file === undefined && file !== null) {
    const allowed = await managedCareer(session, deps, requestedCareerId)
    if (allowed instanceof Response) return finish(allowed)
  }
  if (Object.keys(errors).length > 0) return finish(validationError(errors))
  const upload = file as UploadedFile
  const careerId = await managedCareer(session, deps, requestedCareerId)
  if (careerId instanceof Response) return finish(careerId)

  const content = upload.bytes
  const extension = clientExtension(upload.originalName).toLowerCase()
  const id = deps.newDocumentId()
  const path = `${await documentFolder(deps, careerId, title as string, null)}/original.${extension}`
  const isPdf = extension === "pdf"
  await deps.storage.put(SUPPORT_DISK, path, content)
  const now = deps.now()
  const objectId = deps.newObjectId()
  try {
    await deps.store.transaction(async (tx) => {
      await tx.insertObject(storedOriginal(upload, objectId, path, session.user.id, now))
      await tx.insertDocument({ id, careerId, title: title as string, objectId, previewId: isPdf ? objectId : null, view: isPdf ? VIEW_READY : VIEW_PENDING, uploadedBy: session.user.id, uploadedAt: now })
    })
  } catch (error) {
    await deps.storage.deleteDirectory(SUPPORT_DISK, phpDirname(path))
    throw error
  }
  if (!isPdf) await deps.dispatchView(id, objectId)
  if (isPdf) await queueSupportDocumentText(deps.dispatchText, id, objectId)
  return finish(
    apiJson(
      { message: "Documento subido.", document: { id, title, size: content.length, view: isPdf ? VIEW_READY : VIEW_PENDING, uploaded_at: iso8601(now), ai_readable: true } },
      201,
    ),
  )
}

export async function updateSupportDocument(request: Request, documentId: string, deps: SupportDocumentWriteDeps, requestedCareerId: string | null = null): Promise<Response> {
  const tooLarge = postTooLarge(request, deps.maxPostSize)
  if (tooLarge !== null) return tooLarge
  if (!routeAllows(request)) return unmatchedRoute(request)
  const body = await readBody(request.clone())
  const original = request.clone()
  const { gate, requirements } = throttled(deps, 20)
  const finish = (response: Response) => gate()?.decorate(response) ?? response
  const session = await requireSession(request, requirements, deps.bridge)
  if (session instanceof Response) return finish(session)
  const documentCareer = await deps.store.documentCareer(documentId)
  if (documentCareer === null) return finish(modelNotFound(MODELS.supportDocument, documentId))
  const careerId = await managedCareer(session, deps, requestedCareerId)
  if (careerId instanceof Response) return finish(careerId)
  if (careerId !== documentCareer) return finish(jsonError(404, ""))

  const title = normalizedTitle(body.input.title)
  const errors: Record<string, string[]> = {}
  validateTitle(title, errors)
  const sent = body.files.file !== undefined ? body.files.file : body.input.file
  const upload = phpFilled(sent) ? validateFile(sent, errors) : null
  if (Object.keys(errors).length > 0) return finish(validationError(errors))

  const now = deps.now()
  const extension = upload === null ? "" : clientExtension(upload.originalName).toLowerCase()
  const isPdf = extension === "pdf"
  const objectId = upload === null ? null : deps.newObjectId()
  const own = upload === null ? null : await deps.store.documentFolder(documentId)
  const directory = upload === null ? null : await documentFolder(deps, careerId, title as string, own)
  const path = upload === null || directory === null ? null : await freeOriginal(deps, directory, extension)
  if (upload !== null) await deps.storage.put(SUPPORT_DISK, path as string, upload.bytes)
  const discard = async () => {
    if (path === null) return
    if (directory === own) await deps.storage.delete(SUPPORT_DISK, path)
    else await deps.storage.deleteDirectory(SUPPORT_DISK, phpDirname(path))
  }

  let committed = false

  return finish(
    await settle(original, deps, async () => {
      try {
        await deps.store.transaction(async (tx, afterCommit) => {
          const locked = await tx.lockDocument(documentId)
          if (locked === null) throw new Missing(MODELS.supportDocument, documentId)
          const changes: SupportDocumentChanges = { title: title as string, uploadedBy: session.user.id, uploadedAt: now }
          if (upload === null || objectId === null) return tx.updateDocument(locked.id, changes)
          const replaced = [...new Set([locked.objectId, locked.previewId].filter((value): value is string => value !== null && value !== ""))]
          const objects = await tx.objects(replaced)
          await tx.insertObject(storedOriginal(upload, objectId, path as string, session.user.id, now))
          await tx.updateDocument(locked.id, { ...changes, file: { objectId, previewId: isPdf ? objectId : null, view: isPdf ? VIEW_READY : VIEW_PENDING } })
          await tx.deleteObjects(replaced)
          afterCommit(async () => {
            committed = true
            for (const object of objects) {
              try {
                await deps.storage.delete(object.disk, object.path)
                if (phpDirname(object.path) !== directory) await deps.storage.deleteDirectory(object.disk, phpDirname(object.path))
              } catch (error) {
                console.warn("No se pudo borrar el archivo anterior de un documento de apoyo.", { documento_apoyo_id: locked.id, error: error instanceof Error ? error.message : String(error) })
              }
            }
            if (!isPdf) await deps.dispatchView(locked.id, objectId)
            if (isPdf) await queueSupportDocumentText(deps.dispatchText, locked.id, objectId)
          })
        })
      } catch (error) {
        if (!committed) await discard()
        throw error
      }
      return apiJson({ message: "Documento actualizado." })
    }),
  )
}

export async function destroySupportDocument(request: Request, documentId: string, deps: SupportDocumentWriteDeps, requestedCareerId: string | null = null): Promise<Response> {
  const original = request.clone()
  if (!routeAllows(request)) return unmatchedRoute(request)
  const session = await requireSession(request, { verified: true, activeRole: "required" }, deps.bridge)
  if (session instanceof Response) return session
  const documentCareer = await deps.store.documentCareer(documentId)
  if (documentCareer === null) return modelNotFound(MODELS.supportDocument, documentId)
  const careerId = await managedCareer(session, deps, requestedCareerId)
  if (careerId instanceof Response) return careerId
  if (careerId !== documentCareer) return jsonError(404, "")
  return settle(original, deps, async () => {
    await deps.store.transaction(async (tx, afterCommit) => {
      const locked = await tx.lockDocument(documentId)
      if (locked === null) throw new Missing(MODELS.supportDocument, documentId)
      const objectIds = [...new Set([locked.objectId, locked.previewId].filter((value): value is string => value !== null && value !== ""))]
      const objects = await tx.objects(objectIds)
      await tx.deleteDocument(locked.id)
      await tx.deleteObjects(objectIds)
      afterCommit(async () => {
        for (const object of objects) {
          await deps.storage.delete(object.disk, object.path)
          await deps.storage.deleteDirectory(object.disk, phpDirname(object.path))
        }
      })
    })
    return apiJson({ message: "Documento eliminado." })
  })
}

const AI_READING_REQUIRED = "Indique si la IA puede leer el documento."

export async function setSupportDocumentAiReading(request: Request, documentId: string, deps: SupportDocumentWriteDeps, requestedCareerId: string | null = null): Promise<Response> {
  const original = request.clone()
  if (!routeAllows(request)) return unmatchedRoute(request)
  const session = await requireSession(request, { verified: true, activeRole: "required" }, deps.bridge)
  if (session instanceof Response) return session
  const documentCareer = await deps.store.documentCareer(documentId)
  if (documentCareer === null) return modelNotFound(MODELS.supportDocument, documentId)
  const careerId = await managedCareer(session, deps, requestedCareerId)
  if (careerId instanceof Response) return careerId
  if (careerId !== documentCareer) return jsonError(404, "")
  const readable = (await requestInput(request)).ai_readable
  if (typeof readable !== "boolean") return validationError({ ai_readable: [AI_READING_REQUIRED] })
  return settle(original, deps, async () => {
    await deps.store.transaction(async (tx, afterCommit) => {
      const locked = await tx.lockDocument(documentId)
      if (locked === null) throw new Missing(MODELS.supportDocument, documentId)
      await tx.setAiReading(locked.id, readable)
      if (readable) afterCommit(() => queueSupportDocumentOutline(deps.dispatchOutline, locked.id, locked.objectId))
    })
    return apiJson({ message: readable ? "La IA leerá el documento." : "La IA ya no leerá el documento." })
  })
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

async function readableDocument(request: Request, documentId: string, deps: SupportDocumentWriteDeps): Promise<ReadableDocument | Response> {
  if (!routeAllows(request)) return unmatchedRoute(request)
  const session = await requireSession(request, { verified: true, activeRole: "required" }, deps.bridge)
  if (session instanceof Response) return session
  const document = await deps.store.readable(documentId)
  if (document === null) return modelNotFound(MODELS.supportDocument, documentId)
  const careerId = await readableCareer(session, deps, document.careerId)
  if (careerId === null) return jsonError(403, "")
  if (careerId !== document.careerId) return jsonError(404, "")
  return document
}

function attachment(name: string): string {
  const dot = name.lastIndexOf(".")
  const extension = dot > 0 ? name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "") : ""
  const fallback = `${strSlug(dot > 0 ? name.slice(0, dot) : name) || "documento"}${extension === "" ? "" : `.${extension}`}`
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`
}

export async function downloadSupportDocument(request: Request, documentId: string, deps: SupportDocumentWriteDeps): Promise<Response> {
  const document = await readableDocument(request, documentId, deps)
  if (document instanceof Response) return document
  const original = document.original
  if (original === null || !(await deps.storage.exists(original.disk, original.path))) return jsonError(404, "No se encontró el archivo.")
  const bytes = await deps.storage.get(original.disk, original.path)
  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: {
      ...VIEW_HEADERS,
      "Content-Type": original.mime || "application/octet-stream",
      "Content-Length": String(bytes.length),
      "Content-Disposition": attachment(original.name),
    },
  })
}

export async function viewSupportDocument(request: Request, documentId: string, deps: SupportDocumentWriteDeps): Promise<Response> {
  const document = await readableDocument(request, documentId, deps)
  if (document instanceof Response) return document
  const preview = document.view === VIEW_READY ? document.preview : null
  if (preview === null || !(await deps.storage.exists(preview.disk, preview.path))) return jsonError(404, "")
  const bytes = await deps.storage.get(preview.disk, preview.path)
  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: {
      ...VIEW_HEADERS,
      "Content-Type": "application/pdf",
      "Content-Length": String(bytes.length),
      "Content-Disposition": `inline; filename=${strSlug(document.title) || "documento"}.pdf`,
    },
  })
}
