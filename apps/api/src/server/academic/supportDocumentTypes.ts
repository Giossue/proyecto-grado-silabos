import { randomUUID } from "node:crypto"
import { supportDocumentTypeSchema } from "@silabos/shared/schemas/academic"
import { sqlState } from "../../prisma/errors"
import type { BridgeDeps } from "../auth/types"
import { Missing } from "../http/failures"
import { requestInput } from "../http/input"
import { MODELS } from "../http/models"
import { apiJson, validationError } from "../http/responses"
import { validateSchema } from "../http/schemaValidation"
import type { StorageWriter } from "../http/storageWriter"
import { Rejected, settle } from "../syllabus/reviewDecisions"
import { administratorSession, type SupportDocumentType } from "./supportDocuments"
import { removeStoredFiles, type SupportDocumentTx } from "./supportDocumentWrites"

const TYPE_NAME_TAKEN = "Ya hay un documento con ese nombre."
const TYPE_OWNER_FIXED = "Ya hay archivos subidos. Para cambiar quién lo sube, quítelo de la lista y agréguelo otra vez."

export interface SupportDocumentTypeStore {
  typeNameTaken(name: string, exceptId: string | null): Promise<boolean>
  transaction<T>(work: (tx: SupportDocumentTx, afterCommit: (callback: () => unknown) => void) => Promise<T>): Promise<T>
}

export type SupportDocumentTypeDeps = { bridge: BridgeDeps; store: SupportDocumentTypeStore; storage: Pick<StorageWriter, "delete">; newId?: () => string }

const spaced = (value: unknown): string => (typeof value === "string" ? value.replace(/\s+/gu, " ").trim() : "")
const isOn = (value: unknown): boolean => value === true || value === 1 || value === "1"

async function validated(request: Request, exceptId: string | null, deps: SupportDocumentTypeDeps): Promise<Omit<SupportDocumentType, "id"> | Response> {
  const input = await requestInput(request)
  const { errors } = await validateSchema(supportDocumentTypeSchema({ nameAvailable: async (value) => !(await deps.store.typeNameTaken(spaced(value), exceptId)) }), input)
  if (errors !== null) return validationError(errors)
  return { name: spaced(input.name), hint: spaced(input.hint) || null, required: isOn(input.required), institutional: isOn(input.institutional) }
}

function saved(original: Request, deps: SupportDocumentTypeDeps, work: () => Promise<Response>): Promise<Response> {
  return settle(original, deps, async () => {
    try {
      return await work()
    } catch (error) {
      if (sqlState(error) === "23505") return validationError({ name: [TYPE_NAME_TAKEN] })
      throw error
    }
  })
}

export async function storeSupportDocumentType(request: Request, deps: SupportDocumentTypeDeps): Promise<Response> {
  const original = request.clone()
  const session = await administratorSession(request.clone(), deps.bridge)
  if (session instanceof Response) return session
  const input = await validated(request, null, deps)
  if (input instanceof Response) return input
  return saved(original, deps, async () => {
    const type = { id: (deps.newId ?? randomUUID)(), ...input }
    await deps.store.transaction((tx) => tx.insertType(type))
    return apiJson({ message: "Documento agregado.", type }, 201)
  })
}

export async function updateSupportDocumentType(request: Request, typeId: string, deps: SupportDocumentTypeDeps): Promise<Response> {
  const original = request.clone()
  const session = await administratorSession(request.clone(), deps.bridge)
  if (session instanceof Response) return session
  const input = await validated(request, typeId, deps)
  if (input instanceof Response) return input
  return saved(original, deps, async () => {
    const type = { id: typeId, ...input }
    await deps.store.transaction(async (tx) => {
      const locked = await tx.lockType(typeId)
      if (locked === null) throw new Missing(MODELS.supportDocumentType, typeId)
      if (locked.institutional !== type.institutional && (await tx.typeDocuments(typeId)).length > 0) throw new Rejected(validationError({ institutional: [TYPE_OWNER_FIXED] }))
      await tx.updateType(type)
    })
    return apiJson({ message: "Documento actualizado.", type })
  })
}

export async function destroySupportDocumentType(request: Request, typeId: string, deps: SupportDocumentTypeDeps): Promise<Response> {
  const original = request.clone()
  const session = await administratorSession(request, deps.bridge)
  if (session instanceof Response) return session
  return settle(original, deps, async () => {
    await deps.store.transaction(async (tx, afterCommit) => {
      if ((await tx.lockType(typeId)) === null) throw new Missing(MODELS.supportDocumentType, typeId)
      const documents = await tx.typeDocuments(typeId)
      const objectIds = documents.map(({ objectId }) => objectId)
      const files = await tx.objects(objectIds)
      await tx.deleteDocuments(documents.map(({ id }) => id))
      await tx.deleteObjects(objectIds)
      await tx.deleteType(typeId)
      afterCommit(() => removeStoredFiles(deps.storage, files))
    })
    return apiJson({ message: "Documento eliminado de la lista." })
  })
}
