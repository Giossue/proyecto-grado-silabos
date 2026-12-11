// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { DELIVERY_DATE_INVALID, updateDeliveryDate, type DraftFieldDeps, type DraftSyllabus, type LockedSyllabus } from "./draftField"

const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const CAREER = "c0000000-0000-4000-8000-000000000001"
const SYLLABUS = "50000000-0000-4000-8000-000000000001"
const SUBJECT = "a0000000-0000-4000-8000-000000000001"
const SAVED_AT = "2027-01-15T10:00:00+00:00"

let world: FakeWorld
let facts: DraftSyllabus | null
let locked: LockedSyllabus | null
let log: string[]
let drafts: { id: string; version: number; savedAt: number }[]
let deliveryDates: { id: string; date: string }[]
let states: string[]

const unused = async () => {
  throw new Error("La fecha de entrega no lee ni guarda respuestas.")
}

function deps(): DraftFieldDeps {
  return {
    bridge: fakeDeps(world),
    today: () => "2027-01-15",
    now: () => Date.parse(SAVED_AT) / 1000,
    store: {
      syllabus: async (id) => (facts !== null && facts.id === id.toLowerCase() ? facts : null),
      transaction: async (work) => {
        const writes = [drafts.length, deliveryDates.length]
        try {
          return await work({
            templateForm: unused,
            storedAnswers: unused,
            saveAnswer: unused,
            saveAnswers: unused,
            lockSyllabus: async () => locked,
            saveDeliveryDate: async (id, date) => void deliveryDates.push({ id, date }),
            saveDraft: async (id, version, savedAt, state) => {
              drafts.push({ id, version, savedAt })
              states.push(state)
            },
          })
        } catch (error) {
          drafts.length = writes[0]!
          deliveryDates.length = writes[1]!
          log.push("rollback")
          throw error
        }
      },
    },
  }
}

beforeEach(() => {
  world = {
    sessions: new Map([[golden.sessionId, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW }]]),
    users: [makeUser()],
    assignments: [makeAssignment({ role: "docente", careerId: CAREER })],
  }
  facts = {
    id: SYLLABUS,
    state: "borrador",
    careerId: CAREER,
    convocationState: "abierto",
    processState: "abierto",
    dueOn: "2027-01-20",
    currentTeacher: true,
    writtenByUser: false,
    hasLibrarySubmission: false,
    subjectId: SUBJECT,
  }
  locked = { id: SYLLABUS, state: "borrador", version: 3, subjectId: SUBJECT }
  log = []
  drafts = []
  deliveryDates = []
  states = []
})

describe("PATCH /api/v1/teacher/syllabi/{syllabus}/delivery-date", () => {
  async function choose(body: unknown) {
    const base = apiRequest(`/api/v1/teacher/syllabi/${SYLLABUS}/delivery-date`, {
      method: "PATCH",
      cookie,
      headers: { "content-type": "application/json", "x-csrf-token": golden.csrfToken },
    })
    const response = await updateDeliveryDate(new Request(base, { body: JSON.stringify(body) }), SYLLABUS, deps())
    const text = await response.text()
    return { status: response.status, json: text.startsWith("{") ? (JSON.parse(text) as Record<string, unknown>) : null }
  }

  it("guarda la fecha que eligió el docente y sube la versión del borrador", async () => {
    const { status, json } = await choose({ version_bloqueo: 3, fecha_entrega: "2027-01-14" })
    expect(status).toBe(200)
    expect(deliveryDates).toEqual([{ id: SYLLABUS, date: "2027-01-14" }])
    expect(drafts).toEqual([{ id: SYLLABUS, version: 4, savedAt: Date.parse(SAVED_AT) / 1000 }])
    expect(json).toEqual({ message: "Borrador guardado.", estado: "borrador", version_bloqueo: 4, guardado_en: SAVED_AT, fecha_entrega: "2027-01-14" })
  })

  it("un sílabo sin iniciar pasa a borrador al elegir la fecha", async () => {
    locked = { id: SYLLABUS, state: "sin_iniciar", version: 3, subjectId: SUBJECT, started: true }
    await choose({ version_bloqueo: 3, fecha_entrega: "2027-01-14" })
    expect(states).toEqual(["borrador"])
  })

  it("rechaza una fecha que no es del calendario sin guardar nada", async () => {
    for (const fecha_entrega of ["", "14-01-2027", "2027-02-30", null]) {
      const { status, json } = await choose({ version_bloqueo: 3, fecha_entrega })
      expect(status).toBe(422)
      expect(json?.errors).toEqual({ fecha_entrega: [DELIVERY_DATE_INVALID] })
    }
    expect(deliveryDates).toEqual([])
    expect(drafts).toEqual([])
  })

  it("con otra versión del borrador responde conflicto y no guarda", async () => {
    const { status } = await choose({ version_bloqueo: 2, fecha_entrega: "2027-01-14" })
    expect(status).toBe(409)
    expect(deliveryDates).toEqual([])
    expect(log).toContain("rollback")
  })

  it("un sílabo enviado ya no puede cambiarla", async () => {
    facts = { ...facts!, state: "en_revision" }
    expect((await choose({ version_bloqueo: 3, fecha_entrega: "2027-01-14" })).status).toBe(403)
    expect(deliveryDates).toEqual([])
  })
})
