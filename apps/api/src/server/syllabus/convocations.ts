import { reviewStage } from "@silabos/shared/lib/reviewStages"
import { visibleStatusResponsible } from "@silabos/shared/lib/syllabusVisibleStatus"
import type { PrismaService } from "../../prisma/prisma.service"
import { defaultBridgeDeps, requireSession } from "../auth/requireSession"
import type { BridgeDeps, AppSession } from "../auth/types"
import { isUuid } from "../academic/structure"
import { phpQuery } from "../http/input"
import { lengthAwarePaginator, resolveCurrentPage } from "../http/pagination"
import { queryParams, requestUrl } from "../http/request"
import { aborted, forbidden, apiJson, validationError } from "../http/responses"
import { listingFiltersSchema } from "@silabos/shared/schemas/syllabus"
import { validateSchema } from "../http/schemaValidation"
import { hasRole, ROLE_COORDINATOR } from "./policy"
import { convocationName } from "../shared/convocationName"
import { phpFalsy } from "./teacherSyllabi"
import { createConvocationRepository } from "./convocationQueries"
import { modelNotFound } from "../http/router"
import { MODELS } from "../http/models"
import { requireBound, type Binder } from "./boundSession"

export const TEMPLATE_NAME = "Plantilla institucional de sílabo"

export type ConvocationListFilters = { careerId: string | null; search: string | null; state: string | null }
export type ProcessListRow = { processId: string; processState: string; period: string; convocationId: string | null; convocationState: string | null; syllabiCount: number }
export type ConvocationRecord = { id: string; careerId: string; career: string; state: string; processState: string; period: string; startsOn: string; dueOn: string }
export type LatestRevision = { id: string; stage: { approved: boolean; verified: boolean }; returnedBy: string | null }
export type ConvocationSyllabus = {
  id: string
  subject: string
  code: string
  liveSubject: string
  mallaId: string
  state: string
  visibleStatus: string
  parallel: string
  startedAt: string | null
  latestRevision: LatestRevision | null
  teachers: string[]
}

export interface ConvocationRepository {
  page(filters: ConvocationListFilters, page: number, perPage: number): Promise<{ total: number; items: ProcessListRow[] }>
  convocation(id: string): Promise<ConvocationRecord | null>
  syllabi(convocationId: string): Promise<ConvocationSyllabus[]>
}

export type ConvocationDeps = { bridge: BridgeDeps; convocations: ConvocationRepository; now: () => number }

const PER_PAGE = 20
const CONVOCATION_STATES = ["sin_iniciar", "preparacion", "abierto", "cerrado"]
const PHP_TRIM = /^[ \t\n\r\0\x0B]+|[ \t\n\r\0\x0B]+$/g

export function defaultConvocationDeps(prisma: PrismaService): ConvocationDeps {
  return { bridge: defaultBridgeDeps(), convocations: createConvocationRepository(prisma), now: () => Math.floor(Date.now() / 1000) }
}

function mayView(session: AppSession, convocation: ConvocationRecord): boolean {
  return hasRole(session, ROLE_COORDINATOR) && session.activeRole?.careerId === convocation.careerId
}

export function revisionStage(syllabusState: string, revision: LatestRevision | null): string | null {
  if (syllabusState !== "en_revision" || revision === null) return null
  return reviewStage(revision.stage)
}

function byteOrder(left: string, right: string): number {
  return Buffer.compare(Buffer.from(left), Buffer.from(right))
}

export async function convocations(request: Request, deps: ConvocationDeps): Promise<Response> {
  const session = await requireSession(request, { verified: true, activeRole: "required" }, deps.bridge)
  if (session instanceof Response) return session
  return convocationsFor(request, session, deps)
}

export async function convocationsFor(request: Request, session: AppSession, deps: ConvocationDeps): Promise<Response> {
  if (!hasRole(session, ROLE_COORDINATOR)) return forbidden()
  const input = phpQuery(new URL(request.url))
  const { errors } = await validateSchema(listingFiltersSchema(CONVOCATION_STATES), input)
  if (errors !== null) return validationError(errors)
  const search = typeof input.q === "string" ? input.q.replace(PHP_TRIM, "") : null
  const state = typeof input.state === "string" && CONVOCATION_STATES.includes(input.state) ? input.state : null
  const query = queryParams(new URL(request.url))
  const currentPage = resolveCurrentPage(query.get("page") ?? null)
  const filters = { careerId: session.activeRole?.careerId ?? null, search: phpFalsy(search) ? null : search, state }
  const { total, items } = await deps.convocations.page(filters, currentPage, PER_PAGE)
  const data = items.map((item) => ({
    id: item.convocationId,
    process_id: item.processId,
    name: item.period,
    state: item.convocationState ?? "sin_iniciar",
    process_state: item.processState,
    period: item.period,
    template: TEMPLATE_NAME,
    syllabi_count: item.syllabiCount,
  }))
  return apiJson({
    filters: { q: filters.search, state },
    convocations: lengthAwarePaginator({ items: data, total, perPage: PER_PAGE, currentPage, path: requestUrl(request), query }),
  })
}

function trackingRank({ visibleStatus }: ConvocationSyllabus): number {
  if (visibleStatusResponsible(visibleStatus) === "coordinacion") return 0
  return visibleStatus === "aprobado" ? 2 : 1
}

export function convocationBinder(id: string, deps: Pick<ConvocationDeps, "convocations">): Binder<ConvocationRecord> {
  return async () => {
    const convocation = isUuid(id) ? await deps.convocations.convocation(id) : null
    return convocation === null ? modelNotFound(MODELS.convocation, id) : convocation
  }
}

async function boundConvocation(request: Request, id: string, deps: ConvocationDeps): Promise<{ session: AppSession; convocation: ConvocationRecord } | Response> {
  const bound = await requireBound(request, convocationBinder(id, deps), deps.bridge)
  if (bound instanceof Response) return bound
  return { session: bound.session, convocation: bound.bound }
}

export async function convocationDetail(request: Request, id: string, deps: ConvocationDeps): Promise<Response> {
  const bound = await boundConvocation(request, id, deps)
  if (bound instanceof Response) return bound
  return convocationDetailFor(bound.session, bound.convocation, deps)
}

export async function convocationDetailFor(session: AppSession, convocation: ConvocationRecord, deps: ConvocationDeps): Promise<Response> {
  if (!mayView(session, convocation)) return aborted(403)
  const syllabi = (await deps.convocations.syllabi(convocation.id))
    .map((item, index) => ({ item, index }))
    .sort((left, right) => trackingRank(left.item) - trackingRank(right.item) || byteOrder(`${left.item.liveSubject}|${left.item.parallel}`, `${right.item.liveSubject}|${right.item.parallel}`) || left.index - right.index)
    .map(({ item }) => item)
  const count = (state: string) => syllabi.filter((item) => item.state === state).length
  return apiJson({
    convocation: {
      id: convocation.id,
      name: convocationName(convocation.career, convocation.period),
      state: convocation.state,
      process: { name: convocation.period, state: convocation.processState },
      period: convocation.period,
      template: TEMPLATE_NAME,
      start_date: convocation.startsOn,
      draft_deadline: convocation.dueOn,
      counts: { total: syllabi.length, not_started: count("sin_iniciar"), draft: count("borrador"), in_review: count("en_revision"), approved: count("aprobado") },
      syllabi: syllabi.map((item) => ({
        id: item.id,
        subject: item.subject,
        code: item.code,
        state: item.state,
        estado_visible: item.visibleStatus,
        stage: revisionStage(item.state, item.latestRevision),
        revision_id: item.latestRevision?.id ?? null,
        returned_by: item.state === "correccion_solicitada" ? (item.latestRevision?.returnedBy ?? null) : null,
        malla_id: item.mallaId,
        iniciado_en: item.startedAt,
        parallels: [item.parallel],
        teachers: [...new Set(item.teachers)],
      })),
    },
  })
}
