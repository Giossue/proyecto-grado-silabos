import { jsonError } from "@/server/http/responses"
import { requireSession } from "../auth/requireSession"
import type { BridgeDeps } from "../auth/types"
import { apiJson } from "../http/responses"
import { activeCareerId, resolveCareerScope } from "./careerScope"

export type SupportDocumentRecord = { id: string; title: string; size: number; view: string; uploadedAt: string; aiReadable: boolean }

export interface SupportDocumentRepository {
  careerActive(careerId: string): Promise<boolean>
  forCareer(careerId: string): Promise<SupportDocumentRecord[]>
}

export type SupportDocumentDeps = { bridge: BridgeDeps; documents: SupportDocumentRepository }

async function listed(careerId: string, deps: SupportDocumentDeps): Promise<Response> {
  const documents = await deps.documents.forCareer(careerId)
  return apiJson({
    data: documents.map((document) => ({ id: document.id, title: document.title, size: document.size, view: document.view, uploaded_at: document.uploadedAt, ai_readable: document.aiReadable })),
  })
}

export async function coordinationSupportDocuments(request: Request, deps: SupportDocumentDeps, requestedCareerId: string | null = null): Promise<Response> {
  const session = await requireSession(request, { verified: true, activeRole: "required" }, deps.bridge)
  if (session instanceof Response) return session
  const careerId = await resolveCareerScope(session, requestedCareerId, activeCareerId((id) => deps.documents.careerActive(id)), () => jsonError(403, ""))
  return careerId instanceof Response ? careerId : listed(careerId, deps)
}

export async function teacherSupportDocuments(request: Request, deps: SupportDocumentDeps): Promise<Response> {
  const session = await requireSession(request, { verified: true, activeRole: "required" }, deps.bridge)
  if (session instanceof Response) return session
  const role = session.activeRole
  if (role === null || !["coordinador", "docente"].includes(role.role) || role.careerId === null || !(await deps.documents.careerActive(role.careerId))) return jsonError(403, "")
  return listed(role.careerId, deps)
}
