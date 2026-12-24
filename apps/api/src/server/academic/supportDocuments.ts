import { requireSession } from "../auth/requireSession"
import type { AppSession, BridgeDeps } from "../auth/types"
import { apiJson, forbidden, jsonError } from "../http/responses"
import { routeAllows, unmatchedRoute } from "../http/router"
import { ROLE_ADMINISTRATOR, ROLE_COORDINATOR, ROLE_TEACHER } from "../identity/accountRules"
import { activeCareerId, resolveCareerScope } from "./careerScope"
import type { StagedDocument, SupportDocumentStage, SupportDocumentStages } from "./supportDocumentStage"

export type SupportDocumentType = { id: string; name: string; hint: string | null; required: boolean; institutional: boolean }
export type SupportDocumentRecord = StagedDocument & { fileName: string; size: number; uploadedAt: string }
export type SupportDocumentEntry = { type: SupportDocumentType; document: SupportDocumentRecord | null }

export interface SupportDocumentRepository {
  careerActive(careerId: string): Promise<boolean>
  entries(careerId: string | null): Promise<SupportDocumentEntry[]>
  filesByType(): Promise<{ careers: number; uploaded: Map<string, { careers: number; files: number }> }>
}

export type SupportDocumentDeps = { bridge: BridgeDeps; documents: SupportDocumentRepository; stages: SupportDocumentStages }

export const presentedDocument = (type: Pick<SupportDocumentType, "name">, document: SupportDocumentRecord, stage: SupportDocumentStage) => ({
  id: document.id,
  title: type.name,
  file_name: document.fileName,
  size: document.size,
  stage,
  uploaded_at: document.uploadedAt,
})

async function staged(careerId: string | null, deps: SupportDocumentDeps) {
  const entries = await deps.documents.entries(careerId)
  const documents = entries.flatMap(({ document }) => (document === null ? [] : [document]))
  const stages = await deps.stages(documents)
  return { entries, stages: new Map(documents.map(({ id }, index) => [id, stages[index]])) }
}

async function presentedEntries(careerId: string | null, deps: SupportDocumentDeps) {
  const first = await staged(careerId, deps)
  const { entries, stages } = [...first.stages.values()].includes("sin_lectura") ? await staged(careerId, deps) : first
  return entries.map(({ type, document }) => ({ ...type, document: document === null ? null : presentedDocument(type, document, stages.get(document.id) ?? "listo") }))
}

export async function administratorSession(request: Request, bridge: BridgeDeps): Promise<AppSession | Response> {
  if (!routeAllows(request)) return unmatchedRoute(request)
  const session = await requireSession(request, { verified: true, activeRole: "required" }, bridge)
  if (session instanceof Response) return session
  return session.user.active && session.activeRole?.role === ROLE_ADMINISTRATOR ? session : forbidden()
}

export async function coordinationSupportDocuments(request: Request, deps: SupportDocumentDeps, requestedCareerId: string | null = null): Promise<Response> {
  const session = await requireSession(request, { verified: true, activeRole: "required" }, deps.bridge)
  if (session instanceof Response) return session
  const careerId = await resolveCareerScope(session, requestedCareerId, activeCareerId((id) => deps.documents.careerActive(id)), () => jsonError(403, ""))
  return careerId instanceof Response ? careerId : apiJson({ data: await presentedEntries(careerId, deps), career: careerId })
}

export async function teacherSupportDocuments(request: Request, deps: Pick<SupportDocumentDeps, "bridge" | "documents">): Promise<Response> {
  const session = await requireSession(request, { verified: true, activeRole: "required" }, deps.bridge)
  if (session instanceof Response) return session
  const role = session.activeRole
  if (role === null || ![ROLE_COORDINATOR, ROLE_TEACHER].includes(role.role) || role.careerId === null || !(await deps.documents.careerActive(role.careerId))) return jsonError(403, "")
  const entries = await deps.documents.entries(role.careerId)
  return apiJson({
    data: entries.flatMap(({ type, document }) => (document === null ? [] : [{ id: document.id, title: type.name, size: document.size, uploaded_at: document.uploadedAt }])),
  })
}

export async function supportDocumentTypes(request: Request, deps: SupportDocumentDeps): Promise<Response> {
  const session = await administratorSession(request, deps.bridge)
  if (session instanceof Response) return session
  const [entries, { careers, uploaded }] = await Promise.all([presentedEntries(null, deps), deps.documents.filesByType()])
  return apiJson({ data: entries.map((entry) => ({ ...entry, ...(uploaded.get(entry.id) ?? { careers: 0, files: 0 }) })), careers })
}
