// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { fakeNotificationTransaction, notificationWorld, recipient, type NotificationWorld } from "../notifications/testing"
import { requestCorrection, returnSyllabusToDraft, type DecisionRevision, type DecisionSyllabus, type ReviewDecisionDeps } from "./reviewDecisions"
import type { ReviewRevision } from "./reviewDetails"
import type { DetailSyllabus } from "./syllabusDetail"

const MISSING_RECORD = JSON.stringify({ message: "No se encontró el registro." })

const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const FORBIDDEN = '{"message":"No tiene permiso para hacer esto."}'
const CAREER = "c0000000-0000-4000-8000-000000000001"
const SYLLABUS = "50000000-0000-4000-8000-000000000001"
const REVISION = "70000000-0000-4000-8000-000000000001"
const TEACHER = "a0000000-0000-4000-8000-0000000000aa"
const PAUSED = "Administración pausó el proceso de sílabos: las revisiones se retoman cuando se reanude."
const CLOSED = "El proceso de sílabos está cerrado: la revisión queda solo para consulta y no admite decisiones."
const LATE = "El plazo de entrega venció. Para pedir una corrección, Administración debe prorrogarlo."
const JUSTIFICATION = "Se requiere precisión académica antes de aprobar la revisión."
const paragraphs = (...texts: string[]) => ({ type: "doc", content: texts.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })) })
const SNAPSHOT = {
  sections: [
    {
      key: "objetivos",
      title: "Objetivos",
      fields: [
        { key: "objetivo_general", label: "Objetivo general", quien_llena: "carrera", value: paragraphs("Formar profesionales") },
        { key: "objetivos_especificos", label: "Objetivos específicos", quien_llena: "carrera", value: paragraphs("Analizar los", "datos del curso") },
      ],
    },
    { key: "evaluacion", title: "Evaluación", fields: [{ key: "indicadores_evaluacion", label: "Indicadores", quien_llena: "institucional", value: paragraphs("Parcial 1") }] },
  ],
}

let world: FakeWorld
let notices: NotificationWorld
let syllabus: DetailSyllabus
let revision: ReviewRevision | null
let locked: DecisionSyllabus | null
let lockedRevision: DecisionRevision | null
let latest: string | null
let stage: string | null
let lockedBlock: string | null
let lockedDueOn: string | null
let freshBlock: string | null
let log: string[]

function deps(): ReviewDecisionDeps {
  return {
    bridge: fakeDeps(world),
    store: {
      revision: async (id) => (revision !== null && revision.id === id.toLowerCase() ? revision : null),
      syllabus: async () => syllabus,
      snapshot: async () => SNAPSHOT,
    },
    editableFields: async () => new Set(["objetivos_especificos"]),
    now: () => NOW,
    today: () => "2026-11-30",
    async transaction(work) {
      log.push("begin")
      try {
        const result = await fakeNotificationTransaction(notices, NOW, (notifications) =>
          work({
            notifications,
            teachersFor: async () => [TEACHER],
            lockedDecisionBlock: async () => {
              log.push("lock:process+convocation")
              return lockedBlock
            },
            decisionBlock: async () => freshBlock,
            dueOn: async () => lockedDueOn,
            returnToDraft: async (id) => {
              log.push(`draft:${id}`)
            },
            lockSyllabus: async (id) => {
              log.push(`lock:syllabus:${id}`)
              return locked
            },
            latestRevisionId: async () => latest,
            lockRevision: async (id) => {
              log.push(`lock:revision:${id}`)
              return lockedRevision
            },
            revisionStage: async () => stage,
            requestCorrection: async (id, justification, requestedStage, actor, now, comments) => {
              log.push(`correction:${id}:${requestedStage}:${actor}:${now}:${justification}`)
              if (comments) log.push(`comments:${JSON.stringify(comments)}`)
            },
            markCorrectionRequested: async (id, version, now) => {
              log.push(`syllabus:${id}:correccion_solicitada:${version}:${now}`)
            },
          }),
        )
        log.push("commit")
        return result
      } catch (error) {
        log.push("rollback")
        throw error
      }
    },
  }
}

async function post(body: unknown, id = REVISION) {
  const request = new Request(
    apiRequest(`/api/v1/coordination/reviews/${id}/request-correction`, {
      cookie,
      method: "POST",
      headers: { "x-csrf-token": golden.csrfToken, "content-type": "application/json" },
    }),
    { body: JSON.stringify(body) },
  )
  const response = await requestCorrection(request, id, deps())
  const text = await response.text()
  return { status: response.status, text, json: text.startsWith("{") ? (JSON.parse(text) as Record<string, unknown>) : null }
}

beforeEach(() => {
  world = {
    sessions: new Map([[golden.sessionId, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW }]]),
    users: [makeUser()],
    assignments: [makeAssignment({ role: "coordinador", careerId: CAREER })],
  }
  notices = notificationWorld({ users: [recipient(TEACHER, { name: "Ana Pérez", email: "ana@ueb.edu.ec" })], subjects: new Map([[SYLLABUS, "Biología"]]) })
  syllabus = {
    id: SYLLABUS,
    state: "en_revision",
    visibleStatus: "en_revision",
    careerId: CAREER,
    convocationState: "en_curso",
    processState: "en_curso",
    dueOn: "2026-12-01",
    currentTeacher: false,
    writtenByUser: false,
    hasLibrarySubmission: true,
    subjectId: "a0000000-0000-4000-8000-000000000001",
    convocationId: "b0000000-0000-4000-8000-000000000001",
    subject: "Biología",
    code: "C2",
    parallel: "A",
    career: "Software",
    period: "2026-2",
    startedAt: null,
    savedAt: null,
    version: 4,
    context: {},
  }
  revision = { id: REVISION, syllabusId: SYLLABUS, number: 1, submittedAt: NOW, submittedBy: "Ana Pérez", fingerprint: "x" }
  locked = { id: SYLLABUS, state: "en_revision", version: 4, convocationId: syllabus.convocationId, parallelId: "d0000000-0000-4000-8000-000000000001" }
  lockedRevision = { id: REVISION, number: 1, correctionRequested: false }
  latest = REVISION
  stage = "coordinacion"
  lockedBlock = null
  lockedDueOn = "2026-12-01"
  freshBlock = null
  log = []
})

describe("POST /api/v1/coordination/reviews/{revision}/request-correction", () => {
  it("returns the syllabus to the teacher, and a destination sent by an old client changes nothing", async () => {
    const response = await post({ justification: JUSTIFICATION, correction_destination: "coordinacion" })
    expect(response.status).toBe(200)
    expect(log).toContain(`syllabus:${SYLLABUS}:correccion_solicitada:5:${NOW}`)
    expect(log.some((line) => line.startsWith("destination:"))).toBe(false)
  })

  it("requests the correction, bumps the draft version and notifies the teacher after commit", async () => {
    const response = await post({ justification: `  ${JUSTIFICATION}  ` })
    expect(response.status).toBe(200)
    expect(response.text).toBe(JSON.stringify({ message: "Corrección solicitada." }))
    expect(log).toEqual([
      "begin",
      "lock:process+convocation",
      `lock:syllabus:${SYLLABUS}`,
      `lock:revision:${REVISION}`,
      `correction:${REVISION}:coordinacion:${golden.userId}:${NOW}:${JUSTIFICATION}`,
      `syllabus:${SYLLABUS}:correccion_solicitada:5:${NOW}`,
      "commit",
    ])
    expect(notices.notifications).toEqual([
      {
        userId: TEACHER,
        key: `flujo:silabo.correccion_solicitada:${REVISION}`,
        type: "silabo.correccion_solicitada",
        title: "Sílabo por corregir",
        message: "Biología. Coordinación solicitó una corrección.",
        resourceType: "silabo",
        resourceId: SYLLABUS,
        periodId: null,
        notifiedAt: NOW,
      },
    ])
    expect(notices.mails).toEqual([
      {
        mailable: "workflow",
        to: "ana@ueb.edu.ec",
        data: {
          name: "Ana Pérez",
          title: "Sílabo por corregir",
          body: "Biología. Coordinación solicitó una corrección.",
          url: "http://localhost:3000/",
        },
      },
    ])
  })

  it("validates the general note with its Spanish attribute name and asks for a note or a comment", async () => {
    expect((await post({ justification: "Corto" })).text).toBe(
      JSON.stringify({ message: "El campo nota para el docente debe tener al menos 10 caracteres.", errors: { justification: ["El campo nota para el docente debe tener al menos 10 caracteres."] } }),
    )
    expect((await post({})).json).toEqual({ message: "Escriba la nota para el docente.", errors: { justification: ["Escriba la nota para el docente."] } })
    expect((await post({ justification: ["x"] })).json?.errors).toEqual({
      justification: ["El campo nota para el docente debe ser una cadena de texto.", "El campo nota para el docente debe tener al menos 10 caracteres."],
    })
    expect(log).toEqual([])
  })

  it("stores the anchored comments and writes the justification from them when there is no general note", async () => {
    const comment = { section_key: "objetivos", field_key: "objetivos_especificos", part: " Objetivo 2 ", quote: "Analizar  los\ndatos", text: " Use un verbo medible. " }
    const second = { section_key: "objetivos", field_key: "objetivos_especificos", text: "Agregue un tercer objetivo." }
    const response = await post({ justification: "", comments: [comment, second] })
    expect(response.status).toBe(200)
    const stored = [
      { section_key: "objetivos", field_key: "objetivos_especificos", label: "Objetivos específicos", part: "Objetivo 2", quote: "Analizar  los\ndatos", text: "Use un verbo medible." },
      { section_key: "objetivos", field_key: "objetivos_especificos", label: "Objetivos específicos", part: null, quote: null, text: "Agregue un tercer objetivo." },
    ]
    expect(log).toContain(`correction:${REVISION}:coordinacion:${golden.userId}:${NOW}:Objetivos específicos › Objetivo 2: Use un verbo medible.\nObjetivos específicos: Agregue un tercer objetivo.`)
    expect(log).toContain(`comments:${JSON.stringify(stored)}`)
    expect(log).toContain(`syllabus:${SYLLABUS}:correccion_solicitada:5:${NOW}`)
  })

  it("keeps the general note as the justification when it comes with comments", async () => {
    expect((await post({ justification: JUSTIFICATION, comments: [{ section_key: "objetivos", field_key: "objetivos_especificos", text: "Use un verbo medible." }] })).status).toBe(200)
    expect(log).toContain(`correction:${REVISION}:coordinacion:${golden.userId}:${NOW}:${JUSTIFICATION}`)
    expect(log.some((line) => line.startsWith("comments:["))).toBe(true)
  })

  it("rejects comments on parts the teacher cannot edit or that are not in the sent syllabus, without writing anything", async () => {
    const on = (field_key: string, extra: Record<string, unknown> = {}) => ({ comments: [{ section_key: field_key === "indicadores_evaluacion" ? "evaluacion" : "objetivos", field_key, text: "Revise esta parte.", ...extra }] })
    expect((await post(on("indicadores_evaluacion"))).json).toEqual({
      message: "Este contenido proviene de la plantilla de Administración.",
      errors: { "comments.0.field_key": ["Este contenido proviene de la plantilla de Administración."] },
    })
    expect((await post(on("objetivo_general"))).json?.errors).toEqual({ "comments.0.field_key": ["El docente no puede editar este campo."] })
    expect((await post(on("no_existe"))).json?.errors).toEqual({ "comments.0.field_key": ["Ese campo no está en el sílabo enviado."] })
    expect((await post(on("objetivos_especificos", { quote: "texto inventado" }))).json?.errors).toEqual({ "comments.0.quote": ["La cita no está en ese campo."] })
    expect(log).toEqual([])
  })

  it("only lets the coordinator of the career decide on the coordination route", async () => {
    world.assignments = [makeAssignment({ role: "docente", careerId: CAREER })]
    expect((await post({ justification: JUSTIFICATION })).text).toBe(FORBIDDEN)
    world.assignments = [makeAssignment({ role: "bibliotecario", careerId: null })]
    expect((await post({ justification: JUSTIFICATION })).text).toBe(FORBIDDEN)
    world.assignments = [makeAssignment({ role: "coordinador", careerId: "c0000000-0000-4000-8000-000000000009" })]
    expect((await post({ justification: JUSTIFICATION })).text).toBe(FORBIDDEN)
    expect(log).toEqual([])
    expect(notices.notifications).toEqual([])
  })

  it("answers 403 with the block while Administración keeps the process paused or the convocation is closed, before validating", async () => {
    syllabus = { ...syllabus, processState: "pausado" }
    expect(await post({ justification: "x" })).toMatchObject({ status: 403, text: JSON.stringify({ message: PAUSED }) })
    syllabus = { ...syllabus, convocationState: "cerrado" }
    expect((await post({ justification: JUSTIFICATION })).text).toBe(JSON.stringify({ message: CLOSED }))
    expect(log).toEqual([])
  })

  it("explains, before validating, that a correction cannot be asked once the deadline passed", async () => {
    syllabus = { ...syllabus, dueOn: "2026-11-29" }
    expect(await post({})).toMatchObject({ status: 403, json: { message: LATE } })
    expect(log).toEqual([])
    syllabus = { ...syllabus, dueOn: "2026-11-30" }
    lockedDueOn = "2026-11-30"
    expect((await post({ justification: JUSTIFICATION })).status).toBe(200)
  })

  it("looks at the deadline again under the lock", async () => {
    lockedDueOn = "2026-11-29"
    expect((await post({ justification: JUSTIFICATION })).json).toEqual({ message: LATE, errors: { revision: [LATE] } })
    expect(log.at(-1)).toBe("rollback")
    expect(log.some((line) => line.startsWith("correction:"))).toBe(false)
    expect(notices.mails).toEqual([])
  })

  it("still blocks a pause that lands after authorization, under the lock", async () => {
    lockedBlock = PAUSED
    expect((await post({ justification: JUSTIFICATION })).json).toEqual({ message: PAUSED, errors: { revision: [PAUSED] } })
    expect(log.at(-1)).toBe("rollback")
    expect(notices.notifications).toEqual([])
    expect(notices.mails).toEqual([])
  })

  it("rejects a revision that is no longer the latest one in review, already corrected, or in another stage", async () => {
    latest = "70000000-0000-4000-8000-000000000002"
    expect((await post({ justification: JUSTIFICATION })).json?.errors).toEqual({ revision: ["La revisión dejó de estar disponible para solicitar corrección."] })
    latest = REVISION
    locked = { ...(locked as DecisionSyllabus), state: "correccion_solicitada" }
    expect((await post({ justification: JUSTIFICATION })).json?.errors).toEqual({ revision: ["La revisión dejó de estar disponible para solicitar corrección."] })
    locked = { ...(locked as DecisionSyllabus), state: "en_revision" }
    lockedRevision = { ...(lockedRevision as DecisionRevision), correctionRequested: true }
    expect((await post({ justification: JUSTIFICATION })).json?.errors).toEqual({ revision: ["Esta revisión ya tiene una solicitud de corrección."] })
    lockedRevision = { ...(lockedRevision as DecisionRevision), correctionRequested: false }
    stage = "biblioteca"
    expect((await post({ justification: JUSTIFICATION })).json?.errors).toEqual({ revision: ["La revisión está a cargo de otro revisor en esta etapa."] })
    expect(notices.mails).toEqual([])
  })

  it("answers Laravel's model 404 for unknown or non-UUID revisions", async () => {
    revision = null
    expect(await post({ justification: JUSTIFICATION })).toMatchObject({ status: 404, text: MISSING_RECORD })
    expect(await post({ justification: JUSTIFICATION }, "abc")).toMatchObject({ status: 404, text: MISSING_RECORD })
  })
})

async function giveBack(body: unknown, id = SYLLABUS) {
  const request = new Request(
    apiRequest(`/api/v1/coordination/syllabi/${id}/return-to-draft`, {
      cookie,
      method: "POST",
      headers: { "x-csrf-token": golden.csrfToken, "content-type": "application/json" },
    }),
    { body: JSON.stringify(body) },
  )
  const response = await returnSyllabusToDraft(request, id, deps())
  const text = await response.text()
  return { status: response.status, text, json: text.startsWith("{") ? (JSON.parse(text) as Record<string, unknown>) : null }
}

describe("POST /api/v1/coordination/syllabi/{syllabus}/return-to-draft", () => {
  beforeEach(() => {
    syllabus = { ...syllabus, state: "aprobado" }
    locked = { ...(locked as DecisionSyllabus), state: "aprobado" }
  })

  it("gives an approved syllabus back to the teacher, the same one and not a new one", async () => {
    const response = await giveBack({})
    expect(response.status).toBe(200)
    expect(response.text).toBe(JSON.stringify({ message: "Sílabo devuelto a borrador." }))
    expect(log).toEqual(["begin", expect.stringContaining("lock:"), `lock:syllabus:${SYLLABUS}`, `draft:${SYLLABUS}`, "commit"])
    // No email of its own: the daily summary replaces it.
    expect(notices.mails).toEqual([])
  })

  it("needs no reason and ignores one if sent", async () => {
    expect((await giveBack({ reason: "no" })).status).toBe(200)
  })

  it("only lets the coordinator of the career give an approved syllabus back", async () => {
    world.assignments = [makeAssignment({ role: "docente", careerId: CAREER })]
    expect((await giveBack({})).text).toBe(FORBIDDEN)
    world.assignments = [makeAssignment({ role: "coordinador", careerId: "c0000000-0000-4000-8000-000000000009" })]
    expect((await giveBack({})).text).toBe(FORBIDDEN)
    world.assignments = [makeAssignment({ role: "coordinador", careerId: CAREER })]
    syllabus = { ...syllabus, state: "en_revision" }
    expect((await giveBack({})).text).toBe(FORBIDDEN)
    expect(log).toEqual([])
  })

  it("answers 403 with the block while paused or closed, before validating", async () => {
    syllabus = { ...syllabus, processState: "pausado" }
    expect((await giveBack({})).text).toBe(JSON.stringify({ message: PAUSED }))
    syllabus = { ...syllabus, convocationState: "cerrado" }
    expect((await giveBack({})).text).toBe(JSON.stringify({ message: CLOSED }))
    expect(log).toEqual([])
  })

  it("rejects inside the transaction when the syllabus stopped being approved or got blocked", async () => {
    locked = { ...(locked as DecisionSyllabus), state: "borrador" }
    expect((await giveBack({})).json).toEqual({ message: "Solo se devuelve a borrador un sílabo aprobado.", errors: { syllabus: ["Solo se devuelve a borrador un sílabo aprobado."] } })
    locked = { ...(locked as DecisionSyllabus), state: "aprobado" }
    lockedBlock = PAUSED
    expect((await giveBack({})).json?.errors).toEqual({ syllabus: [PAUSED] })
    expect(log.filter((entry) => entry.startsWith("draft"))).toEqual([])
    expect(notices.mails).toEqual([])
  })

  it("answers Laravel's model 404 for unknown or non-UUID syllabi", async () => {
    expect(await giveBack({}, "abc")).toMatchObject({ status: 404, text: MISSING_RECORD })
  })
})
