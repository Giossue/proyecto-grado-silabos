import type { NamedOptionEntry, OptionSubject, OptionTarget } from "@silabos/shared/lib/optionBank"
import { requireSession } from "../auth/requireSession"
import type { AppSession, BridgeDeps } from "../auth/types"
import type { AiAgentGateway } from "../ai/gateway"
import { cleanGroups, PROPOSAL_MESSAGES, ProposalFailure, proposeGroups, REQUEST_MAX, AI_UNAVAILABLE, storedGroups, type ProposalSource } from "../ai/optionBankProposer"
import { userTag } from "../ai/assistantShared"
import type { PdfPages } from "../files/pdfText"
import { clientExtension, postTooLarge, requestBody, type UploadedFile } from "../files/uploads"
import type { PhpValue } from "../http/input"
import { apiJson, jsonError, validationError } from "../http/responses"
import { routeAllows, unmatchedRoute } from "../http/router"
import { phpDirname, type StorageWriter } from "../http/storageWriter"
import { throttle, type RateLimiter, type Throttle } from "../http/throttle"
import {
  PROPOSAL_DONE,
  PROPOSAL_FAILED,
  PROPOSAL_PENDING,
  PROPOSAL_RUNNING,
  type OptionBankProposalStore,
  type ProposalFile,
  type ProposalRecord,
} from "./optionBankProposalStore"
import { SUPPORT_DISK, validateFile } from "./supportDocumentWrites"

export const MAX_DOCUMENTS = 10
export const PROPOSALS_PER_HOUR = 10
export const SOURCE_REQUIRED = "Elija un documento o suba un archivo."
export const TOO_MANY_DOCUMENTS = `Elija hasta ${MAX_DOCUMENTS} documentos.`
export const UNKNOWN_DOCUMENT = "Uno de los documentos ya no existe. Vuelva a elegirlos."
export const REQUEST_REQUIRED = "Escriba las indicaciones para la IA."
export const REQUEST_TOO_LONG = `Escriba hasta ${REQUEST_MAX} caracteres.`
export const PROPOSAL_RUNNING_ALREADY = "Ya hay una propuesta en curso. Espere a que termine."
export const AI_NOT_READY = "La IA no está disponible por ahora. Inténtelo más tarde."
const PSEUDONYM_PREFIX = "coord"
const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i

export type OptionBankProposalDeps = {
  bridge: BridgeDeps
  store: OptionBankProposalStore
  targets: () => Promise<OptionTarget[]>
  subjects: (careerId: string) => Promise<OptionSubject[]>
  careerBlock: (careerId: string) => Promise<string | null>
  aiReady: () => boolean
  storage: StorageWriter
  limiter: RateLimiter
  newId: () => string
  dispatch: (proposalId: string) => Promise<unknown>
  maxPostSize: number
}

export type ProposalJobDeps = {
  store: OptionBankProposalStore
  targets: () => Promise<OptionTarget[]>
  subjects: (careerId: string) => Promise<OptionSubject[]>
  optionBank: (careerId: string) => Promise<NamedOptionEntry[]>
  storage: StorageWriter
  readPdf: (pdf: Buffer) => Promise<PdfPages>
  readSpreadsheet: (content: Buffer) => Promise<string[]>
  converterEnabled: () => boolean
  convertFile: (content: Buffer, filename: string) => Promise<Buffer>
  gateway: () => AiAgentGateway
  appKey: () => string
  now: () => number
  warn: (message: string, context: Record<string, string>) => void
}

const proposalDirectory = (careerId: string, proposalId: string): string => `propuestas-banco/${careerId}/${proposalId}`

const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : typeof value === "object" && value !== null ? Object.values(value) : [])

const stateOf = (state: string): string => (state === PROPOSAL_DONE ? "lista" : state === PROPOSAL_FAILED ? "fallida" : "pendiente")

async function presented(record: ProposalRecord, targets: () => Promise<OptionTarget[]>, subjects: (careerId: string) => Promise<OptionSubject[]>) {
  const groups = record.state === PROPOSAL_DONE ? cleanGroups(listOf(record.content.grupos).map(fromStored), await targets(), await subjects(record.careerId)) : []
  return {
    proposal: {
      id: record.id,
      state: stateOf(record.state),
      groups,
      error: record.state === PROPOSAL_FAILED ? (PROPOSAL_MESSAGES[record.errorCode ?? ""] ?? PROPOSAL_MESSAGES[AI_UNAVAILABLE]) : null,
    },
  }
}

function fromStored(value: unknown): Record<string, unknown> {
  const group = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {}
  return { nombre: group.nombre, opciones: group.opciones, campos: group.campos, ciclos: group.ciclos, materias: group.materias }
}

async function coordinationCareer(session: AppSession, store: OptionBankProposalStore): Promise<string | null> {
  const role = session.activeRole
  if (role === null || role.role !== "coordinador" || role.careerId === null || !(await store.careerActive(role.careerId))) return null
  return role.careerId
}

function add(errors: Record<string, string[]>, key: string, message: string): void {
  errors[key] ??= []
  if (!errors[key].includes(message)) errors[key].push(message)
}

export async function storeOptionBankProposal(request: Request, deps: OptionBankProposalDeps): Promise<Response> {
  if (!routeAllows(request)) return unmatchedRoute(request)
  const tooLarge = postTooLarge(request, deps.maxPostSize)
  if (tooLarge !== null) return tooLarge
  const body = await requestBody(request.clone())
  let gate: Throttle | null = null
  const finish = (response: Response) => gate?.decorate(response) ?? response
  const session = await requireSession(
    request,
    {
      verified: true,
      activeRole: "required",
      afterAuthentication: async (user) => {
        gate = throttle(deps.limiter, { key: `throttle:propuesta-banco:${user.id}`, maxAttempts: PROPOSALS_PER_HOUR, decaySeconds: 3600 }, deps.bridge.now)
        return gate.hit()
      },
    },
    deps.bridge,
  )
  if (session instanceof Response) return finish(session)
  const careerId = await coordinationCareer(session, deps.store)
  if (careerId === null) return finish(jsonError(403, ""))
  const locked = await deps.careerBlock(careerId)
  if (locked !== null) return finish(validationError({ process: [locked] }))
  if (!deps.aiReady()) return finish(validationError({ proposal: [AI_NOT_READY] }))

  const errors: Record<string, string[]> = {}
  const documents = [...new Set(listOf(body.input.documents).filter((id): id is string => typeof id === "string").map((id) => id.trim()))]
  if (documents.some((id) => !UUID.test(id))) add(errors, "documents", UNKNOWN_DOCUMENT)
  else if (documents.length > MAX_DOCUMENTS) add(errors, "documents", TOO_MANY_DOCUMENTS)
  else if ((await deps.store.ownDocuments(careerId, documents)).length !== documents.length) add(errors, "documents", UNKNOWN_DOCUMENT)
  const sentFile = body.files.file !== undefined && body.files.file !== null ? body.files.file : (body.input.file as PhpValue | undefined)
  const fileSent = !(sentFile === undefined || sentFile === null || sentFile === "")
  const file = fileSent ? validateFile(sentFile as PhpValue | UploadedFile, errors) : null
  const wish = typeof body.input.request === "string" ? body.input.request.trim() : ""
  if (wish === "") add(errors, "request", REQUEST_REQUIRED)
  else if ([...wish].length > REQUEST_MAX) add(errors, "request", REQUEST_TOO_LONG)
  if (documents.length === 0 && !fileSent) add(errors, "documents", SOURCE_REQUIRED)
  if (Object.keys(errors).length > 0) return finish(validationError(errors))
  if ((await deps.store.openProposal(session.user.id, careerId)) !== null) return finish(validationError({ proposal: [PROPOSAL_RUNNING_ALREADY] }))

  const requestId = deps.newId()
  const proposalId = deps.newId()
  let stored: ProposalFile | null = null
  if (file !== null) {
    const extension = clientExtension(file.originalName).toLowerCase()
    stored = { name: file.originalName, path: `${proposalDirectory(careerId, proposalId)}/original.${extension}`, extension }
    await deps.storage.put(SUPPORT_DISK, stored.path, file.bytes)
  }
  try {
    await deps.store.create({ requestId, answerId: proposalId, userId: session.user.id, careerId, input: { documents, file: stored, request: wish } })
  } catch (error) {
    if (stored !== null) await deps.storage.deleteDirectory(SUPPORT_DISK, phpDirname(stored.path))
    throw error
  }
  try {
    await deps.dispatch(proposalId)
  } catch {
    await deps.store.updateProposal(proposalId, { state: PROPOSAL_FAILED, content: {}, errorCode: AI_UNAVAILABLE, completedAt: deps.bridge.now() })
    if (stored !== null) await deps.storage.deleteDirectory(SUPPORT_DISK, phpDirname(stored.path))
  }
  return finish(apiJson({ proposal: { id: proposalId, state: "pendiente", groups: [], error: null } }, 202))
}

export async function showOptionBankProposal(request: Request, proposalId: string, deps: Pick<OptionBankProposalDeps, "bridge" | "store" | "targets" | "subjects">): Promise<Response> {
  if (!routeAllows(request)) return unmatchedRoute(request)
  const session = await requireSession(request, { verified: true, activeRole: "required" }, deps.bridge)
  if (session instanceof Response) return session
  const careerId = await coordinationCareer(session, deps.store)
  if (careerId === null) return jsonError(403, "")
  if (!UUID.test(proposalId)) return jsonError(404, "")
  const record = await deps.store.proposal(proposalId)
  if (record === null || record.userId !== session.user.id || record.careerId !== careerId) return jsonError(404, "")
  return apiJson(await presented(record, deps.targets, deps.subjects))
}

async function fileText(file: ProposalFile, deps: ProposalJobDeps): Promise<string> {
  const content = await deps.storage.get(SUPPORT_DISK, file.path)
  if (file.extension === "xlsx") {
    try {
      return (await deps.readSpreadsheet(content)).join("\n")
    } catch {
      if (!deps.converterEnabled()) return ""
    }
  }
  if (file.extension === "pdf") return (await deps.readPdf(content)).pages.join("\n")
  if (!deps.converterEnabled()) return ""
  return (await deps.readPdf(await deps.convertFile(content, `original.${file.extension}`))).pages.join("\n")
}

async function sourcesOf(record: ProposalRecord, deps: ProposalJobDeps): Promise<ProposalSource[]> {
  const sources: ProposalSource[] = (await deps.store.documentTexts(record.careerId, record.input.documents)).map((document) => ({ title: document.title, text: document.text }))
  const file = record.input.file
  if (file === null) return sources
  try {
    return [...sources, { title: file.name, text: await fileText(file, deps) }]
  } catch (error) {
    deps.warn("No se pudo leer el archivo de la propuesta del banco de opciones.", { mensaje_ia_id: record.id, error: error instanceof Error ? error.message : String(error) })
    return sources
  }
}

export async function runOptionBankProposal(proposalId: string, deps: ProposalJobDeps): Promise<void> {
  const record = await deps.store.transaction(async (tx) => {
    const locked = await tx.lockProposal(proposalId)
    if (locked === null || locked.state !== PROPOSAL_PENDING) return null
    await tx.updateProposal(proposalId, { state: PROPOSAL_RUNNING, content: {}, errorCode: null, completedAt: null })
    return locked
  })
  if (record === null) return
  try {
    const [career, targets, subjects, entries, sources] = await Promise.all([
      deps.store.careerName(record.careerId),
      deps.targets(),
      deps.subjects(record.careerId),
      deps.optionBank(record.careerId),
      sourcesOf(record, deps),
    ])
    const groups = await proposeGroups(
      deps.gateway(),
      { career: career ?? "", request: record.input.request, sources, targets, subjects, existing: entries.map((entry) => entry.name ?? entry.options[0] ?? "").filter((name) => name !== "") },
      userTag(record.userId, deps.appKey(), PSEUDONYM_PREFIX),
    )
    await deps.store.updateProposal(proposalId, {
      state: PROPOSAL_DONE,
      content: { grupos: storedGroups(groups, subjects) },
      errorCode: null,
      completedAt: deps.now(),
    })
  } catch (error) {
    const code = error instanceof ProposalFailure ? error.code : AI_UNAVAILABLE
    if (!(error instanceof ProposalFailure)) deps.warn("No se pudo preparar la propuesta del banco de opciones.", { mensaje_ia_id: proposalId, error: error instanceof Error ? error.message : String(error) })
    await deps.store.updateProposal(proposalId, { state: PROPOSAL_FAILED, content: {}, errorCode: code, completedAt: deps.now() })
  } finally {
    if (record.input.file !== null) await deps.storage.deleteDirectory(SUPPORT_DISK, phpDirname(record.input.file.path)).catch(() => undefined)
  }
}

export async function failOptionBankProposal(proposalId: string, deps: Pick<ProposalJobDeps, "store" | "now">): Promise<void> {
  const record = await deps.store.proposal(proposalId)
  if (record === null || (record.state !== PROPOSAL_PENDING && record.state !== PROPOSAL_RUNNING)) return
  await deps.store.updateProposal(proposalId, { state: PROPOSAL_FAILED, content: {}, errorCode: AI_UNAVAILABLE, completedAt: deps.now() })
}
