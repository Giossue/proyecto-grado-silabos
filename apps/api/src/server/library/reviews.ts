import { requireSession } from "../auth/requireSession"
import type { BridgeDeps, AppSession, SessionRequirements } from "../auth/types"
import { isPhpArray, phpQuery, type PhpArray, type PhpValue } from "../http/input"
import { lengthAwarePaginator, resolveCurrentPage } from "../http/pagination"
import { queryParams, requestUrl, type QueryParams } from "../http/request"
import { jsonError, apiJson, validationError } from "../http/responses"
import { validateSchema } from "../http/schemaValidation"
import { libraryReviewFiltersSchema, REVIEW_OUTCOMES, REVIEW_STATES } from "@silabos/shared/schemas/library"
import type { ApprovedSyllabi } from "../syllabus/approvedSyllabi"
import { LIBRARY_SORTS, listSortOf, type LibrarySort, type ListSort } from "@silabos/shared/schemas/listSort"

export { REVIEW_OUTCOMES, REVIEW_STATES }

export type ReviewPeriod = "actual" | "terminado"

export type ReviewFilters = {
  state: string | null
  search: string | null
  facultyId: string | null
  careerId: string | null
  period: ReviewPeriod
  periodId: string | null
  handledBy: string | null
}

export type ReviewRow = {
  revisionId: string
  syllabusId: string
  revisionNumber: number
  sentAt: string
  sentBy: string
  signedBy: string | null
  responsibleId: string | null
  state: string
  outcome: string | null
  syllabusState: string
  visibleStatus: string
  reviewStage: string | null
}

export type SyllabusSummary = {
  subject: string
  code: string
  faculty: string | null
  career: string
  period: string
  parallel: string
  teachers: string[]
}

export interface LibraryReviewRepository {
  page(filters: ReviewFilters, page: number, perPage: number, sort?: ListSort<LibrarySort>): Promise<{ total: number; items: ReviewRow[] }>
  approved(filters: ReviewFilters): Promise<ApprovedSyllabi>
  summaries(syllabusIds: string[]): Promise<Map<string, SyllabusSummary>>
  userNames(userIds: string[]): Promise<Map<string, string>>
  faculties(): Promise<{ id: string; name: string }[]>
  pastPeriods(): Promise<PastPeriod[]>
  pastCareers(periodId: string, handledBy: string | null): Promise<PastCareer[]>
  existing(table: FilterTable, ids: string[]): Promise<number>
}

export type LibraryReviewDeps = { bridge: BridgeDeps; reviews: LibraryReviewRepository }

const PER_PAGE = 20
const UUID = /^[\da-fA-F]{8}-[\da-fA-F]{4}-[\da-fA-F]{4}-[\da-fA-F]{4}-[\da-fA-F]{12}$/
const PHP_TRIM = /^[ \t\n\r\0\x0B]+|[ \t\n\r\0\x0B]+$/g

class QueryFailed extends Error {}

export type FilterTable = "facultades" | "carreras" | "periodos_academicos"

export function existenceCheck(reviews: LibraryReviewRepository, invalid: () => Error) {
  return (table: FilterTable) => async (value: unknown) => {
    const values = isPhpArray(value) ? Object.values(value) : [value]
    if (values.some((item) => typeof item !== "string" || !UUID.test(item))) throw invalid()
    const distinct = [...new Set(values as string[])]
    return (await reviews.existing(table, distinct)) >= distinct.length
  }
}

type Listing = { session: AppSession; input: PhpArray }

export async function authorizeListing(request: Request, deps: LibraryReviewDeps, afterAuthentication?: SessionRequirements["afterAuthentication"]): Promise<Listing | Response> {
  const session = await requireSession(request, { verified: true, activeRole: "required", afterAuthentication }, deps.bridge)
  if (session instanceof Response) return session
  // Permiso por rol: solo Biblioteca revisa la bibliografía.
  if (session.activeRole?.role !== "bibliotecario") return apiJson({ message: "No tiene permiso para hacer esto." }, 403)
  const input = phpQuery(new URL(request.url))
  let errors: Record<string, string[]> | null
  try {
    errors = (await validateSchema(libraryReviewFiltersSchema(existenceCheck(deps.reviews, () => new QueryFailed())), input)).errors
  } catch (error) {
    if (error instanceof QueryFailed) return jsonError(500, "Server Error")
    throw error
  }
  if (errors !== null) return validationError(errors)
  return { session, input }
}

function optionalString(value: PhpValue | undefined): string | null {
  return typeof value === "string" ? value : null
}

/** Un período anterior con sílabos, para las tarjetas del historial. */
export type PastPeriod = { id: string; code: string; starts_on: string; ends_on: string; syllabi_count: number; careers_count: number }

/** Una carrera con sílabos en un período anterior. */
export type PastCareer = { id: string; name: string; faculty: string | null; syllabi_count: number }

export type ListingLinks = { path: string; query: QueryParams }

export function listingLinks(request: Request): ListingLinks {
  return { path: requestUrl(request), query: queryParams(new URL(request.url)) }
}

async function listing(reviews: LibraryReviewRepository, links: ListingLinks, input: PhpArray, period: ReviewPeriod, periodId: string | null, handledBy: string | null) {
  const state = optionalString(input.state)
  const q = optionalString(input.q)
  const search = q === null ? null : q.replace(PHP_TRIM, "")
  const facultyId = optionalString(input.faculty)
  const careerId = optionalString(input.career)
  const { query } = links
  const currentPage = resolveCurrentPage(query.get("page") ?? null)
  const sort = listSortOf(LIBRARY_SORTS, input.sort, input.dir)
  const filters = { state, search, facultyId, careerId, period, periodId, handledBy }
  const { total, items } = await reviews.page(filters, currentPage, PER_PAGE, sort)
  const syllabi = await reviews.summaries([...new Set(items.map((item) => item.syllabusId))])
  const names = await reviews.userNames([...new Set(items.flatMap((item) => (item.responsibleId === null ? [] : [item.responsibleId])))])
  const data = items.map((item) => {
    const syllabus = syllabi.get(item.syllabusId) ?? null
    return {
      syllabus_id: syllabus === null ? null : item.syllabusId,
      subject: syllabus?.subject ?? null,
      code: syllabus?.code ?? null,
      faculty: syllabus?.faculty ?? null,
      career: syllabus?.career ?? null,
      period: syllabus?.period ?? null,
      parallels: syllabus === null ? [] : [syllabus.parallel],
      teachers: syllabus?.teachers ?? [],
      revision_number: item.revisionNumber,
      revision_id: item.revisionId,
      sent_at: item.sentAt,
      sent_by: item.sentBy,
      signed_by: item.signedBy,
      responsible: item.responsibleId === null ? null : (names.get(item.responsibleId) ?? null),
      state: item.state,
      outcome: item.state !== "pendiente" && typeof item.outcome === "string" ? item.outcome : null,
      syllabus_state: item.syllabusState,
      estado_visible: item.visibleStatus,
      review_stage: item.reviewStage,
    }
  })
  return {
    filters: { q: search === null || search === "" || search === "0" ? null : search, state, faculty: facultyId, career: careerId, period: periodId, mine: handledBy !== null },
    faculties: await reviews.faculties(),
    reviews: lengthAwarePaginator({ items: data, total, perPage: PER_PAGE, currentPage, path: links.path, query }),
    approved: await reviews.approved(filters),
  }
}

export function reviewsListing(reviews: LibraryReviewRepository, links: ListingLinks, input: PhpArray) {
  return listing(reviews, links, input, "actual", null, null)
}

export async function historyListing(reviews: LibraryReviewRepository, links: ListingLinks, session: AppSession, input: PhpArray) {
  const mine = input.mine === "1" || input.mine === 1 || input.mine === true
  const periodId = optionalString(input.period)
  const handledBy = mine ? session.user.id : null
  const result = await listing(reviews, links, input, "terminado", periodId, handledBy)
  return { ...result, periods: await reviews.pastPeriods(), careers: periodId === null ? [] : await reviews.pastCareers(periodId, handledBy) }
}

export async function libraryReviews(request: Request, deps: LibraryReviewDeps): Promise<Response> {
  const authorized = await authorizeListing(request, deps)
  if (authorized instanceof Response) return authorized
  return apiJson(await reviewsListing(deps.reviews, listingLinks(request), authorized.input))
}

export async function libraryHistory(request: Request, deps: LibraryReviewDeps): Promise<Response> {
  const authorized = await authorizeListing(request, deps)
  if (authorized instanceof Response) return authorized
  return apiJson(await historyListing(deps.reviews, listingLinks(request), authorized.session, authorized.input))
}
