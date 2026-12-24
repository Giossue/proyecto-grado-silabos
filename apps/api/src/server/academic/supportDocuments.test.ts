// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import golden from "../http/__fixtures__/laravel-golden.json"
import type { JobTurn } from "../queue/dispatch"
import { coordinationSupportDocuments, supportDocumentTypes, teacherSupportDocuments, type SupportDocumentEntry, type SupportDocumentRecord } from "./supportDocuments"
import { supportDocumentStages } from "./supportDocumentStage"

const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const CAREER = "01a1c5bc-79ca-7331-8f0f-66d63f61c699"
const OTHER = "01a1c5bc-79ce-710d-bc0a-31ddfa3fcff9"
const FORBIDDEN = { status: 403, body: { message: "" } }

const PROJECT = { id: "t-1", name: "Proyecto de carrera", hint: "El vigente.", required: true, institutional: false }
const SKILLS = { id: "t-2", name: "Habilidades blandas", hint: null, required: false, institutional: false }
const RULES = { id: "t-3", name: "Reglamento", hint: null, required: true, institutional: true }
const record = (id: string, over: Partial<SupportDocumentRecord> = {}): SupportDocumentRecord => ({ id, originalId: `o-${id}`, fileName: `${id}.pdf`, size: 1024, indexed: true, uploadedAt: "2026-11-23T15:04:05+00:00", ...over })
const shown = (id: string, title: string, stage: string) => ({ id, title, file_name: `${id}.pdf`, size: 1024, stage, uploaded_at: "2026-11-23T15:04:05+00:00" })

let world: FakeWorld
let active: Set<string>
let entries: Map<string | null, SupportDocumentEntry[]>
let outlineTurn: () => Promise<JobTurn>

const deps = () => ({
  bridge: fakeDeps(world),
  documents: { careerActive: async (id: string) => active.has(id), entries: async (id: string | null) => entries.get(id) ?? [], filesByType: async () => ({ careers: 12, uploaded: new Map([["t-1", { careers: 3, files: 4 }]]) }) },
  stages: supportDocumentStages({ outlineTurn: () => outlineTurn(), readerReady: async () => true }),
})

const asRole = (role: string, careerId: string | null = CAREER) => (world.assignments = [makeAssignment({ role, careerId })])
const read = async (response: Response) => ({ status: response.status, body: JSON.parse(await response.text()) })

beforeEach(() => {
  world = { sessions: new Map([[golden.sessionId, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW - 60 }]]), users: [makeUser()], assignments: [] }
  active = new Set([CAREER, OTHER])
  outlineTurn = async () => "running"
  const institutional = { type: RULES, document: record("d-3") }
  entries = new Map<string | null, SupportDocumentEntry[]>([
    [CAREER, [{ type: PROJECT, document: record("d-1", { indexed: false }) }, { type: SKILLS, document: null }, institutional]],
    [OTHER, [{ type: PROJECT, document: null }, { type: SKILLS, document: null }, { type: RULES, document: null }]],
    [null, [{ type: PROJECT, document: null }, { type: SKILLS, document: null }, institutional]],
  ])
})

describe("GET /api/v1/coordination/support-documents", () => {
  const list = (career: string | null = null) => coordinationSupportDocuments(apiRequest(career === null ? "/api/v1/coordination/support-documents" : `/api/v1/admin/careers/${career}/support-documents`, { cookie }), deps(), career)
  const FORM = [
    { ...PROJECT, document: shown("d-1", "Proyecto de carrera", "leyendo") },
    { ...SKILLS, document: null },
    { ...RULES, document: shown("d-3", "Reglamento", "listo") },
  ]

  it("gives every document that is asked for, with the file of the career, the institutional one and what is missing", async () => {
    asRole("coordinador")
    expect(await read(await list())).toEqual({ status: 200, body: { data: FORM, career: CAREER } })
  })

  it("gives the career in the address to the administrator only", async () => {
    asRole("administrador", null)
    expect(await read(await list(CAREER))).toEqual({ status: 200, body: { data: FORM, career: CAREER } })
    expect((await list()).status).toBe(403)
    for (const role of ["coordinador", "docente"]) {
      asRole(role)
      expect(await read(await list(CAREER))).toEqual(FORBIDDEN)
    }
  })

  it("looks again before saying a document could not be read, because it may have finished in between", async () => {
    asRole("coordinador")
    const unread = record("d-1", { indexed: false })
    entries.set(CAREER, [{ type: PROJECT, document: unread }])
    outlineTurn = async () => {
      entries.set(CAREER, [{ type: PROJECT, document: { ...unread, indexed: true } }])
      return "gone"
    }
    expect((await read(await list())).body.data[0].document.stage).toBe("listo")

    entries.set(CAREER, [{ type: PROJECT, document: unread }])
    outlineTurn = async () => "gone"
    expect((await read(await list())).body.data[0].document.stage).toBe("sin_lectura")
  })

  it("refuses teachers and visitors without a session", async () => {
    asRole("docente")
    expect(await read(await list())).toEqual(FORBIDDEN)
    expect((await coordinationSupportDocuments(apiRequest("/api/v1/coordination/support-documents"), deps())).status).toBe(401)
  })
})

describe("GET /api/v1/teacher/support-documents", () => {
  const list = () => teacherSupportDocuments(apiRequest("/api/v1/teacher/support-documents", { cookie }), deps())

  it.each(["docente", "coordinador"])("gives the %s only the documents that exist, of the career and institutional", async (role) => {
    asRole(role)
    expect(await read(await list())).toEqual({
      status: 200,
      body: {
        data: [
          { id: "d-1", title: "Proyecto de carrera", size: 1024, uploaded_at: "2026-11-23T15:04:05+00:00" },
          { id: "d-3", title: "Reglamento", size: 1024, uploaded_at: "2026-11-23T15:04:05+00:00" },
        ],
      },
    })
    asRole(role, OTHER)
    expect(await read(await list())).toEqual({ status: 200, body: { data: [] } })
  })

  it("refuses the library, the administrator and an inactive career", async () => {
    for (const role of ["bibliotecario", "administrador"]) {
      asRole(role, null)
      expect(await read(await list())).toEqual(FORBIDDEN)
    }
    asRole("docente")
    active.delete(CAREER)
    expect(await read(await list())).toEqual(FORBIDDEN)
  })
})

describe("GET /api/v1/admin/support-document-types", () => {
  const list = () => supportDocumentTypes(apiRequest("/api/v1/admin/support-document-types", { cookie }), deps())

  it("gives the administrator the list, the institutional files and how many careers uploaded theirs", async () => {
    asRole("administrador", null)
    expect(await read(await list())).toEqual({
      status: 200,
      body: { data: [{ ...PROJECT, document: null, careers: 3, files: 4 }, { ...SKILLS, document: null, careers: 0, files: 0 }, { ...RULES, document: shown("d-3", "Reglamento", "listo"), careers: 0, files: 0 }], careers: 12 },
    })
  })

  it.each(["coordinador", "docente"])("refuses a %s", async (role) => {
    asRole(role)
    expect((await list()).status).toBe(403)
  })
})
