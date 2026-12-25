// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import type { ListSort } from "@silabos/shared/schemas/listSort"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { libraryHistory, libraryReviews, type LibraryReviewRepository, type ReviewFilters, type ReviewRow, type SyllabusSummary } from "./reviews"

const SESSION_ID = golden.sessionId
const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(SESSION_ID))}`
const FACULTY = "f0000000-0000-4000-8000-000000000001"
const OTHER_FACULTY = "f0000000-0000-4000-8000-000000000002"
const PERIOD = "e0000000-0000-4000-8000-000000000001"
const CAREER = "c0000000-0000-4000-8000-000000000001"
const SYLLABUS = "50000000-0000-4000-8000-000000000001"
const REVISION = "70000000-0000-4000-8000-000000000001"
const LIBRARIAN = golden.userId

let world: FakeWorld
let approvedCalls: ReviewFilters[]
let careerCalls: [string, string | null][]
let pages: { filters: ReviewFilters; page: number; perPage: number }[]
let rows: ReviewRow[]
let summaries: Map<string, SyllabusSummary>

const row = (overrides: Partial<ReviewRow> = {}): ReviewRow => ({
  revisionId: REVISION,
  syllabusId: SYLLABUS,
  revisionNumber: 1,
  sentAt: "2026-11-20T14:00:00+00:00",
  sentBy: "Docente Uno",
  signedBy: null,
  responsibleId: LIBRARIAN,
  state: "atendido",
  outcome: "devuelto",
  syllabusState: "correccion_solicitada",
  visibleStatus: "correccion_biblioteca",
  reviewStage: null,
  ...overrides,
})

const repository = (): LibraryReviewRepository => ({
  async page(filters, page, perPage) {
    pages.push({ filters, page, perPage })
    return { total: rows.length, items: rows.slice((page - 1) * perPage, page * perPage) }
  },
  async approved(filters) {
    approvedCalls.push(filters)
    return { total: 1, ids: [SYLLABUS] }
  },
  async summaries(ids) {
    return new Map(ids.flatMap((id) => (summaries.has(id) ? [[id, summaries.get(id) as SyllabusSummary]] : [])))
  },
  async userNames(ids) {
    return new Map(ids.filter((id) => id === LIBRARIAN).map((id) => [id, "Bibliotecaria Ñ"]))
  },
  async faculties() {
    return [
      { id: OTHER_FACULTY, name: "Facultad de Ciencias de la Salud" },
      { id: FACULTY, name: "Facultad de Ingeniería" },
    ]
  },
  async pastPeriods() {
    return [{ id: PERIOD, code: "2026-1", starts_on: "2026-01-05", ends_on: "2026-05-29", syllabi_count: 2, careers_count: 1 }]
  },
  async pastCareers(periodId, handledBy) {
    careerCalls.push([periodId, handledBy])
    return [{ id: CAREER, name: "Software", faculty: "Facultad de Ingeniería", syllabi_count: 2 }]
  },
  async existing(table, ids) {
    const known = { facultades: [FACULTY, OTHER_FACULTY], carreras: [CAREER], periodos_academicos: [PERIOD] }[table]
    return ids.filter((id) => known.includes(id.toLowerCase())).length
  },
})

function deps() {
  return { bridge: fakeDeps(world), reviews: repository() }
}

async function get(handler: typeof libraryReviews, path: string) {
  const response = await handler(apiRequest(path, { cookie }), deps())
  const text = await response.text()
  return { status: response.status, text, json: JSON.parse(text) as Record<string, unknown> }
}

beforeEach(() => {
  world = {
    sessions: new Map([[SESSION_ID, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW }]]),
    users: [makeUser()],
    assignments: [makeAssignment({ role: "bibliotecario", careerId: null, careerLabel: null })],
  }
  pages = []
  careerCalls = []
  approvedCalls = []
  rows = [row()]
  summaries = new Map([
    [
      SYLLABUS,
      {
        subject: "Cálculo",
        code: "MAT-101",
        faculty: "Facultad de Ingeniería",
        career: "Software · SW-1",
        period: "2026-2",
        parallel: "A",
        teachers: ["Docente Uno", "Docente Dos"],
      },
    ],
  ])
})

describe("GET /api/v1/library/reviews", () => {
  it("lists the current convocation with the summary of each syllabus, byte for byte", async () => {
    const result = await get(libraryReviews, "/api/v1/library/reviews")
    expect(result.status).toBe(200)
    expect(approvedCalls).toEqual([pages[0].filters])
    expect(pages).toEqual([
      { filters: { state: null, search: null, facultyId: null, careerId: null, period: "actual", periodId: null, handledBy: null }, page: 1, perPage: 20 },
    ])
    expect(result.text).toBe(
      '{"filters":{"q":null,"state":null,"faculty":null,"career":null,"period":null,"mine":false},' +
        `"faculties":[{"id":"${OTHER_FACULTY}","name":"Facultad de Ciencias de la Salud"},{"id":"${FACULTY}","name":"Facultad de Ingeniería"}],` +
        '"reviews":{"current_page":1,"data":[{' +
        `"syllabus_id":"${SYLLABUS}","subject":"Cálculo","code":"MAT-101","faculty":"Facultad de Ingeniería","career":"Software · SW-1",` +
        '"period":"2026-2","parallels":["A"],"teachers":["Docente Uno","Docente Dos"],"revision_number":1,' +
        `"revision_id":"${REVISION}","sent_at":"2026-11-20T14:00:00+00:00","sent_by":"Docente Uno","signed_by":null,` +
        '"responsible":"Bibliotecaria Ñ","state":"atendido","outcome":"devuelto","syllabus_state":"correccion_solicitada","estado_visible":"correccion_biblioteca","review_stage":null}],' +
        '"first_page_url":"http://localhost:3000/api/v1/library/reviews?page=1","from":1,"last_page":1,' +
        '"last_page_url":"http://localhost:3000/api/v1/library/reviews?page=1",' +
        '"links":[{"url":null,"label":"pagination.previous","page":null,"active":false},' +
        '{"url":"http://localhost:3000/api/v1/library/reviews?page=1","label":"1","page":1,"active":true},' +
        '{"url":null,"label":"pagination.next","page":null,"active":false}],' +
        '"next_page_url":null,"path":"http://localhost:3000/api/v1/library/reviews","per_page":20,"prev_page_url":null,"to":1,"total":1},' +
        `"approved":{"total":1,"ids":["${SYLLABUS}"]}}`,
    )
  })

  it("gives a pending review no outcome and a missing responsible null", async () => {
    rows = [row({ state: "pendiente", outcome: "pendiente", responsibleId: null, syllabusState: "en_revision", reviewStage: "biblioteca" })]
    const [item] = ((await get(libraryReviews, "/api/v1/library/reviews")).json.reviews as { data: Record<string, unknown>[] }).data
    expect(item).toMatchObject({ state: "pendiente", outcome: null, responsible: null, review_stage: "biblioteca" })
  })

  it("tells an approved syllabus apart and keeps what the library did with it", async () => {
    rows = [row({ state: "firmado", outcome: "firmado", syllabusState: "aprobado" })]
    const [item] = ((await get(libraryReviews, "/api/v1/library/reviews?state=firmado")).json.reviews as { data: Record<string, unknown>[] }).data
    expect(item).toMatchObject({ state: "firmado", outcome: "firmado" })
    expect(pages[0].filters.state).toBe("firmado")
  })

  it("filters by faculty, state and text, keeping «0» as a search but not as the q filter", async () => {
    const result = await get(libraryReviews, `/api/v1/library/reviews?faculty=${FACULTY}&state=pendiente&q=%20%C3%81rbol%20`)
    expect(result.json.filters).toEqual({ q: "Árbol", state: "pendiente", faculty: FACULTY, career: null, period: null, mine: false })
    expect(pages[0].filters).toMatchObject({ facultyId: FACULTY, state: "pendiente", search: "Árbol" })
    const zero = await get(libraryReviews, "/api/v1/library/reviews?q=0")
    expect((zero.json.filters as Record<string, unknown>).q).toBeNull()
    expect(pages[1].filters.search).toBe("0")
  })

  it("validates the filters with Laravel's messages", async () => {
    const missing = "f0000000-0000-4000-8000-000000000009"
    expect((await get(libraryReviews, `/api/v1/library/reviews?faculty=${missing}`)).json.errors).toEqual({
      faculty: ["El valor seleccionado en facultad no es válido."],
    })
    expect((await get(libraryReviews, "/api/v1/library/reviews?state=otro&q=" + "a".repeat(121))).json.errors).toEqual({
      state: ["El valor seleccionado en estado no es válido."],
      q: ["El campo búsqueda no debe tener más de 120 caracteres."],
    })
    expect(pages).toEqual([])
  })

  it("rejects a faculty that is not a UUID without querying it, like Laravel's validator", async () => {
    expect(await get(libraryReviews, "/api/v1/library/reviews?faculty=abc")).toMatchObject({
      status: 422,
      json: { message: "El campo facultad debe ser un UUID válido.", errors: { faculty: ["El campo facultad debe ser un UUID válido."] } },
    })
  })

  it("is only for the library role", async () => {
    world.assignments = [makeAssignment({ role: "coordinador" })]
    expect(await get(libraryReviews, "/api/v1/library/reviews")).toMatchObject({ status: 403, text: '{"message":"No tiene permiso para hacer esto."}' })
    expect(pages).toEqual([])
  })

  it("keeps the query string in the page links", async () => {
    rows = Array.from({ length: 21 }, (_, index) => row({ revisionId: `${index}` }))
    const reviews = (await get(libraryReviews, "/api/v1/library/reviews?state=atendido&page=2")).json.reviews as Record<string, unknown>
    expect(pages[0].page).toBe(2)
    expect(reviews.prev_page_url).toBe("http://localhost:3000/api/v1/library/reviews?state=atendido&page=1")
    expect((reviews.data as unknown[]).length).toBe(1)
  })
})

describe("GET /api/v1/library/history", () => {
  it("lists past convocations with their periods, and only mine on request", async () => {
    const all = await get(libraryHistory, "/api/v1/library/history")
    expect(Object.keys(all.json)).toEqual(["filters", "faculties", "reviews", "approved", "periods", "careers"])
    expect(all.json.periods).toEqual([{ id: PERIOD, code: "2026-1", starts_on: "2026-01-05", ends_on: "2026-05-29", syllabi_count: 2, careers_count: 1 }])
    expect(pages[0].filters).toEqual({ state: null, search: null, facultyId: null, careerId: null, period: "terminado", periodId: null, handledBy: null })
    const mine = await get(libraryHistory, `/api/v1/library/history?mine=1&period=${PERIOD}`)
    expect(mine.json.filters).toEqual({ q: null, state: null, faculty: null, career: null, period: PERIOD, mine: true })
    expect(pages[1].filters).toMatchObject({ period: "terminado", periodId: PERIOD, handledBy: LIBRARIAN })
    await get(libraryHistory, "/api/v1/library/history?mine=0")
    expect(pages[2].filters.handledBy).toBeNull()
  })

  it("lists the careers only of the chosen period, and filters by one of them", async () => {
    expect((await get(libraryHistory, "/api/v1/library/history")).json.careers).toEqual([])
    const chosen = await get(libraryHistory, `/api/v1/library/history?period=${PERIOD}&career=${CAREER}&mine=1`)
    expect(chosen.json.careers).toEqual([{ id: CAREER, name: "Software", faculty: "Facultad de Ingeniería", syllabi_count: 2 }])
    expect(careerCalls).toEqual([[PERIOD, LIBRARIAN]])
    expect(pages[1].filters).toMatchObject({ careerId: CAREER, periodId: PERIOD })
    expect((await get(libraryHistory, "/api/v1/library/history?career=c0000000-0000-4000-8000-000000000009")).json.errors).toEqual({ career: ["El valor seleccionado en carrera no es válido."] })
  })

  it("validates mine and period", async () => {
    expect((await get(libraryHistory, "/api/v1/library/history?mine=true&period=e0000000-0000-4000-8000-000000000009")).json.errors).toEqual({
      period: ["El valor seleccionado en período no es válido."],
      mine: ["El campo solo mis revisiones debe ser verdadero o falso."],
    })
  })

  it("is forbidden to coordination", async () => {
    world.assignments = [makeAssignment({ role: "coordinador" })]
    expect((await get(libraryHistory, "/api/v1/library/history")).status).toBe(403)
  })
})

describe("ordering the library lists", () => {
  const subjects = Array.from({ length: 25 }, (_, index) => `Materia ${String(index + 1).padStart(2, "0")}`)
  let sorts: unknown[]

  const sortingDeps = () => ({
    bridge: fakeDeps(world),
    reviews: {
      ...repository(),
      async page(_filters: ReviewFilters, page: number, perPage: number, sort?: ListSort) {
        sorts.push(sort ?? null)
        const all = subjects.map((subject, index) => row({ revisionId: subject, syllabusId: `s${index}`, sentBy: subject }))
        const ordered = sort ? all.toSorted((left, right) => (sort.direction === "asc" ? 1 : -1) * left.sentBy.localeCompare(right.sentBy)) : all
        return { total: all.length, items: ordered.slice((page - 1) * perPage, page * perPage) }
      },
    },
  })

  const sorted = async (handler: typeof libraryReviews, path: string) => {
    const response = await handler(apiRequest(path, { cookie }), sortingDeps())
    const text = await response.text()
    return { status: response.status, text, json: JSON.parse(text) as Record<string, unknown> }
  }

  const sentBy = (json: Record<string, unknown>): string[] => (json.reviews as { data: { sent_by: string }[] }).data.map((item) => item.sent_by)

  beforeEach(() => {
    sorts = []
  })

  it("sorts the current reviews by the chosen column across every page", async () => {
    const { status, json } = await sorted(libraryReviews, "/api/v1/library/reviews?sort=subject&dir=desc&page=2")
    expect(status).toBe(200)
    expect(sorts).toEqual([{ column: "subject", direction: "desc" }])
    expect(sentBy(json)).toEqual(["Materia 05", "Materia 04", "Materia 03", "Materia 02", "Materia 01"])
    expect(json.filters).toEqual({ q: null, state: null, faculty: null, career: null, period: null, mine: false })
  })

  it("sorts the history by the chosen column", async () => {
    const { json } = await sorted(libraryHistory, "/api/v1/library/history?sort=career&dir=asc")
    expect(sorts).toEqual([{ column: "career", direction: "asc" }])
    expect(sentBy(json)).toEqual(subjects.slice(0, 20))
  })

  it("keeps today's order and payload when no column is chosen", async () => {
    const plain = await get(libraryReviews, "/api/v1/library/reviews")
    const { json } = await sorted(libraryReviews, "/api/v1/library/reviews")
    expect(sorts).toEqual([null])
    expect(Object.keys(json)).toEqual(Object.keys(plain.json))
    expect(sentBy(json)).toEqual(subjects.slice(0, 20))
  })

  it("rejects a column or direction outside the whitelist", async () => {
    const { status, json } = await sorted(libraryHistory, "/api/v1/library/history?sort=email&dir=up")
    expect(status).toBe(422)
    expect(json.errors).toEqual({ sort: ["El valor seleccionado en orden no es válido."], dir: ["El valor seleccionado en dirección del orden no es válido."] })
    expect(sorts).toEqual([])
  })
})
