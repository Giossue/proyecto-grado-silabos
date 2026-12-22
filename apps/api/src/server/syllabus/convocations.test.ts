// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import {
  convocationDetail,
  convocations,
  type ConvocationListFilters,
  type ConvocationRecord,
  type ConvocationRepository,
  type ConvocationSyllabus,
  type ProcessListRow,
} from "./convocations"

const MISSING_RECORD = JSON.stringify({ message: "No se encontró el registro." })

const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const FORBIDDEN = '{"message":"No tiene permiso para hacer esto."}'
const CAREER = "c0000000-0000-4000-8000-000000000001"
const CONVOCATION = "cc000000-0000-4000-8000-000000000001"
const PROCESS = "cd000000-0000-4000-8000-000000000001"

let world: FakeWorld
let listCalls: { filters: ConvocationListFilters; page: number }[]
let rows: ProcessListRow[]
let record: ConvocationRecord | null
let syllabi: ConvocationSyllabus[]

const repository = (): ConvocationRepository => ({
  async page(filters, page) {
    listCalls.push({ filters, page })
    return { total: rows.length, items: rows }
  },
  async convocation(id) {
    return record !== null && record.id === id.toLowerCase() ? record : null
  },
  async syllabi() {
    return syllabi
  },
})

const deps = () => ({ bridge: fakeDeps(world), convocations: repository(), now: () => NOW })

async function send(handler: (request: Request) => Promise<Response>, path: string, method = "GET") {
  const response = await handler(apiRequest(path, { cookie, method, headers: { "x-csrf-token": golden.csrfToken } }))
  const text = await response.text()
  return { status: response.status, text, json: text.startsWith("{") ? (JSON.parse(text) as Record<string, unknown>) : null }
}

const syllabus = (overrides: Partial<ConvocationSyllabus> = {}): ConvocationSyllabus => ({
  id: "50000000-0000-4000-8000-000000000001",
  subject: "Redes",
  code: "SW-501",
  liveSubject: "Redes",
  mallaId: "60000000-0000-4000-8000-000000000001",
  state: "sin_iniciar",
  visibleStatus: "sin_iniciar",
  parallel: "A",
  startedAt: null,
  latestRevision: null,
  teachers: ["Ana", "Ana", "Luis"],
  ...overrides,
})

beforeEach(() => {
  world = {
    sessions: new Map([[golden.sessionId, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW }]]),
    users: [makeUser()],
    assignments: [makeAssignment({ role: "coordinador", careerId: CAREER })],
  }
  listCalls = []
  rows = [
    { processId: PROCESS, processState: "abierto", period: "2026-2", convocationId: CONVOCATION, convocationState: "abierto", syllabiCount: 7 },
    { processId: "cd000000-0000-4000-8000-000000000002", processState: "cerrado", period: "2026-1", convocationId: null, convocationState: null, syllabiCount: 0 },
  ]
  record = { id: CONVOCATION, careerId: CAREER, career: "Software", state: "abierto", processState: "abierto", period: "2026-2", startsOn: "2026-11-10", dueOn: "2026-12-10" }
  syllabi = []
})

describe("GET /api/v1/coordination/convocations", () => {
  it("lists the institutional processes with the career's convocation", async () => {
    const { status, text } = await send((request) => convocations(request, deps()), "/api/v1/coordination/convocations?q=2026&state=all")
    expect(status).toBe(200)
    expect(listCalls).toEqual([{ filters: { careerId: CAREER, search: "2026", state: null }, page: 1 }])
    const json = JSON.parse(text)
    expect(json.filters).toEqual({ q: "2026", state: null })
    expect(json.convocations.data).toEqual([
      { id: CONVOCATION, process_id: PROCESS, name: "2026-2", state: "abierto", process_state: "abierto", period: "2026-2", template: "Plantilla institucional de sílabo", syllabi_count: 7 },
      { id: null, process_id: "cd000000-0000-4000-8000-000000000002", name: "2026-1", state: "sin_iniciar", process_state: "cerrado", period: "2026-1", template: "Plantilla institucional de sílabo", syllabi_count: 0 },
    ])
    expect(text).toBe(JSON.stringify(json))
  })

  it("filters by state and validates like Laravel", async () => {
    await send((request) => convocations(request, deps()), "/api/v1/coordination/convocations?state=sin_iniciar&q=0")
    expect(listCalls[0].filters).toEqual({ careerId: CAREER, search: null, state: "sin_iniciar" })
    const { json } = await send((request) => convocations(request, deps()), "/api/v1/coordination/convocations?state=otro")
    expect(json?.errors).toEqual({ state: ["El valor seleccionado en estado no es válido."] })
  })

  it("is only for the coordinator", async () => {
    world.assignments = [makeAssignment({ role: "docente", careerId: CAREER })]
    expect((await send((request) => convocations(request, deps()), "/api/v1/coordination/convocations")).text).toBe(FORBIDDEN)
  })
})

describe("GET /api/v1/coordination/convocations/{convocation}", () => {
  it("leaves the approved syllabi at the end", async () => {
    syllabi = [
      syllabus({ id: "50000000-0000-4000-8000-000000000011", liveSubject: "Algoritmos", state: "aprobado", visibleStatus: "aprobado" }),
      syllabus({ id: "50000000-0000-4000-8000-000000000012", liveSubject: "Redes", state: "borrador", visibleStatus: "borrador" }),
    ]

    const { text } = await send((request) => convocationDetail(request, CONVOCATION, deps()), `/api/v1/coordination/convocations/${CONVOCATION}`)

    expect(JSON.parse(text).convocation.syllabi.map((item: { estado_visible: string }) => item.estado_visible)).toEqual(["borrador", "aprobado"])
  })

  it("shows first what waits for Coordination and then by live subject and parallel", async () => {
    syllabi = [
      syllabus({ id: "50000000-0000-4000-8000-000000000002", liveSubject: "Redes", parallel: "B", state: "en_revision", visibleStatus: "en_coordinacion", latestRevision: { id: "r2", stage: { approved: false, verified: true }, returnedBy: null } }),
      syllabus({ id: "50000000-0000-4000-8000-000000000003", liveSubject: "Álgebra", subject: "Algebra lineal", state: "correccion_solicitada", visibleStatus: "correccion_biblioteca", latestRevision: { id: "r3", stage: { approved: false, verified: false }, returnedBy: "biblioteca" } }),
      syllabus({ liveSubject: "Bases", state: "borrador", visibleStatus: "borrador", startedAt: "2026-11-11T10:00:00+00:00" }),
    ]
    const { status, text } = await send((request) => convocationDetail(request, CONVOCATION, deps()), `/api/v1/coordination/convocations/${CONVOCATION}`)
    expect(status).toBe(200)
    const json = JSON.parse(text)
    expect(json.convocation).toMatchObject({
      id: CONVOCATION,
      name: "Software · 2026-2",
      state: "abierto",
      process: { name: "2026-2", state: "abierto" },
      period: "2026-2",
      template: "Plantilla institucional de sílabo",
      start_date: "2026-11-10",
      draft_deadline: "2026-12-10",
      counts: { total: 3, not_started: 0, draft: 1, in_review: 1, approved: 0 },
    })
    expect(json.convocation.syllabi).toEqual([
      { id: "50000000-0000-4000-8000-000000000002", subject: "Redes", code: "SW-501", state: "en_revision", estado_visible: "en_coordinacion", stage: "coordinacion", revision_id: "r2", returned_by: null, malla_id: "60000000-0000-4000-8000-000000000001", iniciado_en: null, parallels: ["B"], teachers: ["Ana", "Luis"] },
      { id: "50000000-0000-4000-8000-000000000001", subject: "Redes", code: "SW-501", state: "borrador", estado_visible: "borrador", stage: null, revision_id: null, returned_by: null, malla_id: "60000000-0000-4000-8000-000000000001", iniciado_en: "2026-11-11T10:00:00+00:00", parallels: ["A"], teachers: ["Ana", "Luis"] },
      { id: "50000000-0000-4000-8000-000000000003", subject: "Algebra lineal", code: "SW-501", state: "correccion_solicitada", estado_visible: "correccion_biblioteca", stage: null, revision_id: "r3", returned_by: "biblioteca", malla_id: "60000000-0000-4000-8000-000000000001", iniciado_en: null, parallels: ["A"], teachers: ["Ana", "Luis"] },
    ])
  })

  it("follows each syllabus under review through coordination, the library and the teacher's final signature", async () => {
    const sent = (id: string, parallel: string, stage: { approved: boolean; verified: boolean }) =>
      syllabus({ id, liveSubject: "Redes", parallel, state: "en_revision", latestRevision: { id: `r${parallel}`, stage, returnedBy: null } })
    syllabi = [
      sent("50000000-0000-4000-8000-000000000011", "A", { approved: false, verified: false }),
      sent("50000000-0000-4000-8000-000000000012", "B", { approved: true, verified: false }),
      sent("50000000-0000-4000-8000-000000000013", "C", { approved: true, verified: true }),
    ]
    const { text } = await send((request) => convocationDetail(request, CONVOCATION, deps()), `/api/v1/coordination/convocations/${CONVOCATION}`)
    expect(JSON.parse(text).convocation.syllabi.map((item: { stage: string | null }) => item.stage)).toEqual(["coordinacion", "biblioteca", "docente"])
  })

  it("aborts with an empty 403 for another career and leaves unknown ones to Laravel", async () => {
    world.assignments = [makeAssignment({ role: "coordinador", careerId: "c0000000-0000-4000-8000-000000000009" })]
    const denied = await send((request) => convocationDetail(request, CONVOCATION, deps()), `/api/v1/coordination/convocations/${CONVOCATION}`)
    expect(denied).toMatchObject({ status: 403, text: '{"message":""}' })
    expect(await send((request) => convocationDetail(request, "cc000000-0000-4000-8000-00000000ffff", deps()), "/api/v1/coordination/convocations/x")).toMatchObject({ status: 404, text: MISSING_RECORD })
    expect(await send((request) => convocationDetail(request, "x", deps()), "/api/v1/coordination/convocations/x")).toMatchObject({ status: 404, text: MISSING_RECORD })
  })
})
