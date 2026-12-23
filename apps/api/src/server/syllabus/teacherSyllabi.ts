import type { ApprovedSyllabi } from "./approvedSyllabi"
import { shiftLabel } from "./identificationCard"
import { defaultBridgeDeps, requireSession } from "../auth/requireSession"
import type { PrismaService } from "../../prisma/prisma.service"
import type { BridgeDeps, AppSession } from "../auth/types"
import { phpQuery, type PhpArray } from "../http/input"
import { strnatcasecmp } from "../http/naturalSort"
import { lengthAwarePaginator, resolveCurrentPage } from "../http/pagination"
import { queryParams, requestUrl } from "../http/request"
import { aborted, forbidden, apiJson, validationError } from "../http/responses"
import { listingFiltersSchema } from "@silabos/shared/schemas/syllabus"
import { validateSchema } from "../http/schemaValidation"
import { hasRole, processAvailability, ROLE_TEACHER } from "./policy"
import { institutionToday } from "../shared/clock"
import { convocationName } from "../shared/convocationName"
import { createTeacherSyllabusRepository } from "./teacherSyllabusQueries"
import { unmatchedRoute, routeAllows } from "../http/router"
import { SYLLABUS_STATES } from "@silabos/shared/lib/syllabusStates"
import { SYLLABUS_VISIBLE_STATUSES } from "@silabos/shared/lib/syllabusVisibleStatus"

export type TeacherPageFilters = { userId: string; careerId: string | null; search: string | null; state: string | null }

export type TeacherSyllabusRow = {
  id: string
  subject: string
  code: string
  career: string
  period: string
  state: string
  visibleStatus: string
  startedAt: string | null
  parallel: string
  shift?: string | null
  savedAt: string | null
  process: Parameters<typeof processAvailability>[0]
}

export type PastSyllabusRow = {
  id: string
  careerId: string
  careerCode: string
  career: string
  subject: string
  period: string
  periodEndsOn: string
  state: string
  visibleStatus: string
  parallel: string
  savedAt: string | null
}

export interface TeacherSyllabusRepository {
  page(filters: TeacherPageFilters, page: number, perPage: number): Promise<{ total: number; items: TeacherSyllabusRow[] }>
  approved(filters: TeacherPageFilters): Promise<ApprovedSyllabi>
  convocationOpen(careerId: string | null): Promise<boolean>
  past(userId: string, careerId: string | null): Promise<PastSyllabusRow[]>
}

export type TeacherSyllabusDeps = { bridge: BridgeDeps; syllabi: TeacherSyllabusRepository }

const PER_PAGE = 20
const FILTER_STATES = [...SYLLABUS_STATES, ...SYLLABUS_VISIBLE_STATUSES]
const PHP_TRIM = /^[ \t\n\r\0\x0B]+|[ \t\n\r\0\x0B]+$/g

export function defaultTeacherSyllabusDeps(prisma: PrismaService): TeacherSyllabusDeps {
  return { bridge: defaultBridgeDeps(), syllabi: createTeacherSyllabusRepository(prisma) }
}

export function phpFalsy(value: string | null): boolean {
  return value === null || value === "" || value === "0"
}

async function teacherInput(request: Request, session: AppSession): Promise<{ session: AppSession; input: PhpArray } | Response> {
  if (!hasRole(session, ROLE_TEACHER)) return forbidden()
  const input = phpQuery(new URL(request.url))
  const { errors } = await validateSchema(listingFiltersSchema(FILTER_STATES), input)
  if (errors !== null) return validationError(errors)
  return { session, input }
}

export async function teacherSyllabi(request: Request, deps: TeacherSyllabusDeps): Promise<Response> {
  const session = await requireSession(request, { verified: true, activeRole: "required" }, deps.bridge)
  if (session instanceof Response) return session
  return teacherSyllabiFor(request, session, deps)
}

export async function teacherSyllabiFor(request: Request, authenticated: AppSession, deps: TeacherSyllabusDeps): Promise<Response> {
  const authorized = await teacherInput(request, authenticated)
  if (authorized instanceof Response) return authorized
  const { session, input } = authorized
  const search = typeof input.q === "string" ? input.q.replace(PHP_TRIM, "") : null
  const state = typeof input.state === "string" && FILTER_STATES.includes(input.state as never) ? input.state : null
  const careerId = session.activeRole?.careerId ?? null
  const query = queryParams(new URL(request.url))
  const currentPage = resolveCurrentPage(query.get("page") ?? null)
  const filters = { userId: session.user.id, careerId, search: phpFalsy(search) ? null : search, state }
  const { total, items } = await deps.syllabi.page(filters, currentPage, PER_PAGE)
  const today = institutionToday()
  const data = items.map((item) => ({
    id: item.id,
    subject: item.subject,
    code: item.code,
    convocation: convocationName(item.career, item.period),
    period: item.period,
    state: item.state,
    estado_visible: item.visibleStatus,
    proceso_disponibilidad: processAvailability(item.process, today),
    iniciado_en: item.startedAt,
    parallels: [item.parallel],
    shift: shiftLabel(item.shift),
    guardado_en: item.savedAt,
  }))
  return apiJson({
    filters: { q: phpFalsy(search) ? null : search, state },
    syllabi: lengthAwarePaginator({ items: data, total, perPage: PER_PAGE, currentPage, path: requestUrl(request), query }),
    approved: await deps.syllabi.approved(filters),
    convocation_open: await deps.syllabi.convocationOpen(careerId),
  })
}

export async function teacherHistory(request: Request, deps: TeacherSyllabusDeps): Promise<Response> {
  const session = await requireSession(request, { verified: true, activeRole: "required" }, deps.bridge)
  if (session instanceof Response) return session
  return teacherHistoryFor(request, session, deps)
}

export async function teacherHistoryFor(request: Request, authenticated: AppSession, deps: TeacherSyllabusDeps): Promise<Response> {
  const authorized = await teacherInput(request, authenticated)
  if (authorized instanceof Response) return authorized
  const groups = new Map<string, { id: string; code: string; name: string; syllabi_count: number }>()
  for (const item of await deps.syllabi.past(authorized.session.user.id, null)) {
    const group = groups.get(item.careerId)
    if (group) group.syllabi_count++
    else groups.set(item.careerId, { id: item.careerId, code: item.careerCode, name: item.career, syllabi_count: 1 })
  }
  return apiJson({ careers: [...groups.values()].sort((left, right) => strnatcasecmp(left.name, right.name)) })
}

export async function teacherHistoryCareer(request: Request, career: string, deps: TeacherSyllabusDeps): Promise<Response> {
  if (!routeAllows(request)) return unmatchedRoute(request)
  const session = await requireSession(request, { verified: true, activeRole: "required" }, deps.bridge)
  if (session instanceof Response) return session
  return teacherHistoryCareerFor(request, session, career, deps)
}

export async function teacherHistoryCareerFor(request: Request, authenticated: AppSession, career: string, deps: TeacherSyllabusDeps): Promise<Response> {
  const authorized = await teacherInput(request, authenticated)
  if (authorized instanceof Response) return authorized
  const syllabi = (await deps.syllabi.past(authorized.session.user.id, career)).sort((left, right) => (left.periodEndsOn === right.periodEndsOn ? 0 : left.periodEndsOn < right.periodEndsOn ? 1 : -1))
  if (syllabi.length === 0) return aborted(404)
  return apiJson({
    career: { id: career, name: syllabi[0].career },
    syllabi: syllabi.map((item) => ({ id: item.id, subject: item.subject, period: item.period, state: item.state, estado_visible: item.visibleStatus, parallels: [item.parallel], guardado_en: item.savedAt })),
  })
}
