// @vitest-environment node
import { MODELS } from "../http/models"
import { Missing } from "../http/failures"
import { beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { closeProcess, finalizeEndedProcesses, type ClosingDeps } from "./processClosing"
import type { ProcessRow } from "./processes"

const MISSING_RECORD = JSON.stringify({ message: "No se encontró el registro." })

const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const FORBIDDEN = '{"message":"No tiene permiso para hacer esto."}'
const PROCESS = "cd000000-0000-4000-8000-000000000001"
const DRAFT = "50000000-0000-4000-8000-000000000001"
const UNSTARTED = "50000000-0000-4000-8000-000000000002"

let world: FakeWorld
let process: ProcessRow | null
let lockedState: string | null
let syllabi: { id: string; context: unknown }[]
let snapshot: (id: string) => Record<string, unknown>
let log: string[]

function deps(): ClosingDeps {
  return {
    bridge: fakeDeps(world),
    processes: { find: async (id) => (process !== null && process.id === id ? process : null) },
    now: () => NOW,
    removePreviews: async (period) => void log.push(`previews:${period}`),
    async transaction(work) {
      log.push("begin")
      const result = await work({
        lockProcess: async (id) => {
          log.push(`lock:process:${id}`)
          return lockedState
        },
        closeProcess: async (id, keepPausedAt) => void log.push(`close:${id}:${keepPausedAt}`),
        lockOpenSyllabi: async (id) => {
          log.push(`lock:syllabi:${id}`)
          return syllabi
        },
        snapshot: async (id) => snapshot(id),
        storeClosedDocument: async (id, document) => void log.push(`closed:${id}:${JSON.stringify(document)}`),
        keepClosingFacts: async (id) => void log.push(`facts:${id}`),
        closeConvocations: async (id) => void log.push(`convocations:${id}`),
        periodCode: async () => "ENERO-MAYO 2027",
      })
      log.push("commit")
      return result
    },
  }
}

async function close(body: unknown = {}, id = PROCESS) {
  const request = new Request(
    apiRequest(`/api/v1/admin/processes/${id}/cerrar`, { cookie, method: "POST", headers: { "x-csrf-token": golden.csrfToken, "content-type": "application/json" } }),
    { body: JSON.stringify(body) },
  )
  const response = await closeProcess(request, id, deps())
  const text = await response.text()
  return { status: response.status, text, json: text.startsWith("{") ? (JSON.parse(text) as Record<string, unknown>) : null }
}

beforeEach(() => {
  world = {
    sessions: new Map([[golden.sessionId, { id: golden.sessionId, userId: golden.userId, payload: sessionPayload(loggedInAttributes()), lastActivity: NOW }]]),
    users: [makeUser()],
    assignments: [makeAssignment({ role: "administrador", careerId: null, careerLabel: null })],
  }
  process = { id: PROCESS, state: "en_curso", period: "2026-2", periodId: "p", periodEndsOn: "2027-03-01", startsOn: "2026-11-01", dueOn: "2026-12-01", convocationsCount: 2, extensions: 0, startedCount: 0 }
  lockedState = "en_curso"
  syllabi = [
    { id: DRAFT, context: { career: { name: "Software" } } },
    { id: UNSTARTED, context: [] },
  ]
  snapshot = (id) => ({ schema_version: 9, syllabus: id })
  log = []
})

describe("POST admin/processes/{p}/cerrar", () => {
  it("freezes the unsent syllabi, closes the convocations and the process, then removes the period previews", async () => {
    expect(await close()).toMatchObject({ status: 200, json: { message: "Proceso de sílabos cerrado." } })
    expect(log).toEqual([
      "begin",
      `lock:process:${PROCESS}`,
      `close:${PROCESS}:false`,
      `lock:syllabi:${PROCESS}`,
      `closed:${DRAFT}:${JSON.stringify({ schema_version: 9, syllabus: DRAFT })}`,
      `closed:${UNSTARTED}:${JSON.stringify({ schema_version: 9, syllabus: UNSTARTED })}`,
      `facts:${PROCESS}`,
      `convocations:${PROCESS}`,
      "commit",
      "previews:ENERO-MAYO 2027",
    ])
  })

  it("keeps the pause moment when it closes a paused process", async () => {
    process = { ...process!, state: "pausado" }
    lockedState = "pausado"
    await close()
    expect(log).toContain(`close:${PROCESS}:true`)
  })

  it("only lets Administration close an open or paused process", async () => {
    world.assignments = [makeAssignment({ role: "coordinador" })]
    expect((await close()).text).toBe(FORBIDDEN)
    world.assignments = [makeAssignment({ role: "administrador", careerId: null, careerLabel: null })]
    process = { ...process!, state: "cerrado" }
    expect((await close()).text).toBe(FORBIDDEN)
    expect(log).toEqual([])
  })

  it("validates the confirmation flag and the state under the lock", async () => {
    expect((await close({ confirmar_rehacer: "quizás" })).json).toEqual({
      message: "El campo confirmación para rehacer los sílabos debe ser verdadero o falso.",
      errors: { confirmar_rehacer: ["El campo confirmación para rehacer los sílabos debe ser verdadero o falso."] },
    })
    lockedState = "cerrado"
    expect((await close()).json).toEqual({ message: "El proceso no está en un estado que admita esta acción.", errors: { process: ["El proceso no está en un estado que admita esta acción."] } })
  })

  it("answers Laravel's model 404 for an unknown or malformed process", async () => {
    expect(await close({}, "cd000000-0000-4000-8000-00000000ffff")).toMatchObject({ status: 404, text: MISSING_RECORD })
    expect(await close({}, "abc")).toMatchObject({ status: 404, text: MISSING_RECORD })
  })

  it("rolls the whole closing back and answers Laravel's model 404 when the institutional template is gone", async () => {
    snapshot = () => {
      throw new Missing(MODELS.template)
    }
    expect(await close()).toMatchObject({ status: 404, json: { message: "No se encontró el registro." } })
    expect(log).not.toContain("commit")
  })
})

describe("finalizeEndedProcesses", () => {
  it("finalizes, like «Finalizar», each open or paused process whose period ended", async () => {
    syllabi = [{ id: DRAFT, context: {} }]
    snapshot = () => ({ version: 1 })
    lockedState = "pausado"
    expect(await finalizeEndedProcesses(async () => [PROCESS], deps())).toBe(1)
    expect(log).toEqual(["begin", `lock:process:${PROCESS}`, `close:${PROCESS}:true`, `lock:syllabi:${PROCESS}`, `closed:${DRAFT}:{"version":1}`, `facts:${PROCESS}`, `convocations:${PROCESS}`, "commit", "previews:ENERO-MAYO 2027"])
  })

  it("skips a process that someone finalized or deleted in the meantime", async () => {
    lockedState = "cerrado"
    expect(await finalizeEndedProcesses(async () => [PROCESS], deps())).toBe(0)
    lockedState = null
    expect(await finalizeEndedProcesses(async () => [PROCESS], deps())).toBe(0)
    expect(log.filter((entry) => entry.startsWith("close:") || entry.startsWith("previews:"))).toEqual([])
  })
})

