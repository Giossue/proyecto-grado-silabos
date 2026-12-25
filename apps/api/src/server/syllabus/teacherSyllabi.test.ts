// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { teacherHistory, teacherSyllabi, type PastSyllabusRow, type TeacherPageFilters, type TeacherSyllabusDeps, type TeacherSyllabusRepository, type TeacherSyllabusRow } from "./teacherSyllabi"
import type { VersionRow } from "./syllabusVersionStore"

const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const FORBIDDEN = '{"message":"No tiene permiso para hacer esto."}'
const CAREER = "c0000000-0000-4000-8000-000000000001"

let world: FakeWorld
let approvedCalls: TeacherPageFilters[]
let pages: { filters: TeacherPageFilters; page: number; perPage: number }[]
let current: TeacherSyllabusRow[]
let past: PastSyllabusRow[]
let pastCalls: string[]
let open: boolean
let kept: VersionRow[]
let keptCalls: [string, string][]

const row = (overrides: Partial<TeacherSyllabusRow> = {}): TeacherSyllabusRow => ({
  id: "50000000-0000-4000-8000-000000000001",
  subject: "Biología",
  code: "C2",
  career: "Software",
  period: "2026-2",
  state: "borrador",
  visibleStatus: "borrador",
  startedAt: "2026-11-20T14:00:00+00:00",
  parallel: "O2",
  shift: "vespertina",
  savedAt: null,
  process: { convocationState: "en_curso", processState: "en_curso", dueOn: "2999-01-01" },
  ...overrides,
})

const pastRow = (overrides: Partial<PastSyllabusRow> = {}): PastSyllabusRow => ({
  id: "50000000-0000-4000-8000-000000000009",
  career: "Software",
  faculty: "Ciencias Administrativas",
  subject: "Álgebra",
  period: "2025-2",
  periodStartsOn: "2025-10-01",
  periodEndsOn: "2026-03-01",
  state: "aprobado",
  visibleStatus: "aprobado",
  parallel: "A",
  ...overrides,
})

const repository = (): TeacherSyllabusRepository => ({
  async page(filters, page, perPage) {
    pages.push({ filters, page, perPage })
    return { total: current.length, items: current.slice((page - 1) * perPage, page * perPage) }
  },
  async approved(filters) {
    approvedCalls.push(filters)
    return { total: 1, ids: [CAREER] }
  },
  async convocationOpen(careerId) {
    return open && careerId === CAREER
  },
  async past(userId) {
    pastCalls.push(userId)
    return past
  },
})

const deps = (): TeacherSyllabusDeps => ({
  bridge: fakeDeps(world),
  syllabi: repository(),
  versions: {
    async keptOnLeaving(userId, careerId) {
      keptCalls.push([userId, careerId])
      return kept
    },
  },
})

async function call(handler: (request: Request) => Promise<Response>, path: string) {
  const response = await handler(apiRequest(path, { cookie }))
  const text = await response.text()
  return { status: response.status, text, json: text.startsWith("{") ? (JSON.parse(text) as Record<string, unknown>) : null }
}

const list = (path: string) => call((request) => teacherSyllabi(request, deps()), path)
const history = (path: string) => call((request) => teacherHistory(request, deps()), path)

beforeEach(() => {
  world = {
    sessions: new Map([[golden.sessionId, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW }]]),
    users: [makeUser()],
    assignments: [makeAssignment({ role: "docente", careerId: CAREER })],
  }
  pages = []
  approvedCalls = []
  current = [row()]
  past = []
  pastCalls = []
  open = true
  kept = []
  keptCalls = []
})

describe("GET /api/v1/teacher/syllabi", () => {
  it("lists the teacher's current syllabi of the active career with the exact Laravel payload", async () => {
    const { status, text, json } = await list("/api/v1/teacher/syllabi?q=bio")
    expect(status).toBe(200)
    expect(pages).toEqual([{ filters: { userId: golden.userId, careerId: CAREER, search: "bio", state: null }, page: 1, perPage: 20 }])
    expect(approvedCalls).toEqual([pages[0].filters])
    const syllabi = json?.syllabi as Record<string, unknown>
    expect(syllabi.data).toEqual([
      {
        id: "50000000-0000-4000-8000-000000000001",
        subject: "Biología",
        code: "C2",
        convocation: "Software · 2026-2",
        period: "2026-2",
        state: "borrador",
        estado_visible: "borrador",
        proceso_disponibilidad: "disponible",
        iniciado_en: "2026-11-20T14:00:00+00:00",
        parallels: ["O2"],
        shift: "Vespertina",
        guardado_en: null,
      },
    ])
    expect(Object.keys(json ?? {})).toEqual(["filters", "syllabi", "approved", "convocation_open", "kept_versions"])
    expect(json?.filters).toEqual({ q: "bio", state: null })
    expect(json?.convocation_open).toBe(true)
    expect(syllabi.first_page_url).toBe("http://localhost:3000/api/v1/teacher/syllabi?q=bio&page=1")
    expect(text).toBe(JSON.stringify(JSON.parse(text)))
    expect(text).toContain('"subject":"Biología"')
  })

  it("keeps a falsy search out of the query and the filters, and ignores state=all", async () => {
    const { json } = await list("/api/v1/teacher/syllabi?q=0&state=all")
    expect(pages[0].filters).toEqual({ userId: golden.userId, careerId: CAREER, search: null, state: null })
    expect(json?.filters).toEqual({ q: null, state: null })
  })

  it("filters by an explicit state", async () => {
    const { json } = await list("/api/v1/teacher/syllabi?state=en_revision&page=2")
    expect(pages[0]).toEqual({ filters: { userId: golden.userId, careerId: CAREER, search: null, state: "en_revision" }, page: 2, perPage: 20 })
    expect(json?.filters).toEqual({ q: null, state: "en_revision" })
  })

  it("filtra también por el estado visible, y sigue aceptando los nombres de siempre de las direcciones guardadas", async () => {
    const { json } = await list("/api/v1/teacher/syllabi?state=pendiente_firma_docente")
    expect(pages[0]?.filters.state).toBe("pendiente_firma_docente")
    expect(json?.filters).toEqual({ q: null, state: "pendiente_firma_docente" })
  })

  it("no acepta un estado inventado", async () => {
    const { status } = await list("/api/v1/teacher/syllabi?state=inventado")
    expect(status).toBe(422)
  })

  it("lists what the teacher wrote in parallels they no longer have, without the answers", async () => {
    kept = [{ id: "90000000-0000-4000-8000-000000000001", savedAt: Date.UTC(2026, 11, 20, 14) / 1000, reason: "cambio_docente", subject: "Biología", parallel: "B", period: "2026-2" }]
    const { json } = await list("/api/v1/teacher/syllabi")
    expect(keptCalls).toEqual([[golden.userId, CAREER]])
    expect(json?.kept_versions).toEqual([{ id: kept[0].id, saved_at: "2026-12-20T14:00:00+00:00", reason: "cambio_docente", subject: "Biología", parallel: "B", period: "2026-2" }])
  })

  it("says whether the career has an open convocation", async () => {
    open = false
    expect((await list("/api/v1/teacher/syllabi")).json?.convocation_open).toBe(false)
  })

  it("forbids a coordinator", async () => {
    world.assignments = [makeAssignment({ role: "coordinador", careerId: CAREER })]
    const { status, text } = await list("/api/v1/teacher/syllabi")
    expect(status).toBe(403)
    expect(text).toBe(FORBIDDEN)
    expect(pages).toEqual([])
  })

  it("validates the filters with Laravel's Spanish messages", async () => {
    const { status, json } = await list(`/api/v1/teacher/syllabi?q=${"a".repeat(121)}&state=otro&page=0`)
    expect(status).toBe(422)
    expect(json).toEqual({
      message: "El campo búsqueda no debe tener más de 120 caracteres. (y 2 errores más)",
      errors: {
        q: ["El campo búsqueda no debe tener más de 120 caracteres."],
        state: ["El valor seleccionado en estado no es válido."],
        page: ["El campo página debe ser al menos 1."],
      },
    })
  })

  it("requires a session", async () => {
    const response = await teacherSyllabi(apiRequest("/api/v1/teacher/syllabi"), deps())
    expect(response.status).toBe(401)
    expect(await response.text()).toBe('{"message":"Unauthenticated."}')
  })
})

describe("GET /api/v1/teacher/history", () => {
  it("lists the past syllabi of every career, from the latest period and then by subject and parallel", async () => {
    past = [
      pastRow({ id: "s1", periodEndsOn: "2025-08-01", period: "2025-1", career: "Enfermería" }),
      pastRow({ id: "s2", subject: "Redes", parallel: "B" }),
      pastRow({ id: "s3", subject: "Redes", state: "borrador", visibleStatus: "borrador" }),
      pastRow({ id: "s4" }),
    ]
    const { status, json } = await history("/api/v1/teacher/history")
    const syllabi = json?.syllabi as Record<string, unknown>[]
    expect(status).toBe(200)
    expect(pastCalls).toEqual([golden.userId])
    expect(syllabi.map((item) => item.id)).toEqual(["s4", "s3", "s2", "s1"])
    expect(syllabi[1]).toEqual({ id: "s3", period: "2025-2", period_starts_on: "2025-10-01", period_ends_on: "2026-03-01", subject: "Redes", parallels: ["A"], career: "Software", faculty: "Ciencias Administrativas", state: "borrador", estado_visible: "borrador" })
    expect(syllabi[3]).toMatchObject({ period: "2025-1", career: "Enfermería", state: "aprobado" })
  })

  it("returns an empty list and validates like the current list", async () => {
    expect((await history("/api/v1/teacher/history")).text).toBe('{"syllabi":[]}')
    expect((await history("/api/v1/teacher/history?state=x")).status).toBe(422)
  })

  it("forbids a librarian", async () => {
    world.assignments = [makeAssignment({ role: "bibliotecario", careerId: null })]
    expect((await history("/api/v1/teacher/history")).text).toBe(FORBIDDEN)
  })
})
