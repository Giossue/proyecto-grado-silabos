// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { dashboardDeadline, dashboardIndex, type ConvocationRecord, type DashboardRepository, type ProcessRecord, type TeacherSyllabus } from "./dashboard"
import type { RequiredDocuments } from "../academic/requiredDocuments"
import type { CareerReadinessFacts, ProcessSyllabusCounts, SetupRepository } from "./setupChecklist"
import { fakeTemplateStore, goldenTemplate } from "../configuration/testing"
import type { SyllabusTemplate } from "../configuration/templatePresentation"

const SESSION_ID = golden.sessionId
const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(SESSION_ID))}`
const PROCESS = "10000000-0000-4000-8000-000000000001"
const CONVOCATION = "20000000-0000-4000-8000-000000000001"

let world: FakeWorld
let inProgress: ProcessRecord | null
let latest: ProcessRecord | null
let convocation: ConvocationRecord | null
let teacherSyllabi: TeacherSyllabus[]
let finalized: ConvocationRecord | null
let calls: string[]
let setup: SetupWorld
let template: SyllabusTemplate | null

type DashboardBody = {
  metrics: unknown[]
  setup: { title: string; done: number; total: number; started: boolean; ready: boolean; steps: Record<string, unknown>[] }
  deadline: unknown
  coordination_convocation: unknown
}

type SetupWorld = {
  activeFaculty: boolean
  facultiesWithoutLogo: string[]
  activeCareers: number
  withoutCoordinator: number
  roles: string[]
  processExists: boolean
  hasDocument: boolean
  counts: ProcessSyllabusCounts
  readiness: CareerReadinessFacts | null
  activeTeacher: boolean
  careerDocuments: RequiredDocuments
  institutionalDocuments: RequiredDocuments
}

const SUBJECTS = ["30000000-0000-4000-8000-000000000001", "30000000-0000-4000-8000-000000000002"]
const TEMPLATE_HINT = "En «Formulario», las preguntas del docente; en «Documento», la hoja de Word que usa sus respuestas."

function officialTemplate(): SyllabusTemplate {
  const golden = goldenTemplate()
  return { ...golden, sections: golden.sections.filter((section) => section.key !== "sinteticos") }
}

const setupRepository = (): SetupRepository => ({
  activeFacultyExists: async () => setup.activeFaculty,
  facultiesWithoutLogo: async () => setup.facultiesWithoutLogo,
  activeCareerCount: async () => setup.activeCareers,
  activeCareersWithoutCoordinator: async () => setup.withoutCoordinator,
  activeUserWithRole: async (role) => setup.roles.includes(role),
  processExists: async () => setup.processExists,
  templateHasDocument: async () => setup.hasDocument,
  processSyllabusCounts: async (processId) => {
    calls.push(`counts:${processId}`)
    return setup.counts
  },
  careerReadiness: async (careerId) => {
    calls.push(`readiness:${careerId}`)
    return setup.readiness
  },
  careerHasActiveTeacher: async () => setup.activeTeacher,
  requiredDocuments: async (careerId) => (careerId === null ? setup.institutionalDocuments : setup.careerDocuments),
})

const process = (overrides: Partial<ProcessRecord> = {}): ProcessRecord => ({
  id: PROCESS,
  state: "en_curso",
  period: "2026-2",
  startsOn: "2026-11-01",
  dueOn: "2026-11-30",
  periodEndsOn: "2027-03-15",
  ...overrides,
})

const repository = (): DashboardRepository => ({
  async inProgressProcess() {
    calls.push("inProgress")
    return inProgress
  },
  async latestProcess() {
    calls.push("latest")
    return latest
  },
  async convocation(careerId, processId) {
    calls.push(`convocation:${careerId}:${processId}`)
    return convocation
  },
  async teacherOpenSyllabi(userId, careerId) {
    calls.push(`teacher:${userId}:${careerId}`)
    return teacherSyllabi
  },
  async finalizedTeacherConvocation(userId, processId, careerId) {
    calls.push(`finalized:${userId}:${processId}:${careerId}`)
    return finalized
  },
  async libraryCounts() {
    return { pendiente: 3, atendido: 2, firmado: 1 }
  },
})

function asRole(role: string, careerId: string | null = "c-1") {
  world.assignments = [makeAssignment({ role, careerId })]
}

async function call(handler: typeof dashboardDeadline, path: string, today = "2026-11-23") {
  const response = await handler(apiRequest(path, { cookie }), {
    bridge: fakeDeps(world),
    dashboard: repository(),
    today: () => today,
    setup: setupRepository(),
    templates: fakeTemplateStore({ template }),
  })
  const text = await response.text()
  return { status: response.status, text, json: response.status === 299 ? null : (JSON.parse(text) as Record<string, unknown>) }
}

const deadline = (overrides: Record<string, unknown> = {}) => ({
  period: "2026-2",
  starts_at: "2026-11-01",
  due_at: "2026-11-30",
  state: "active",
  days_until_start: 0,
  days_until_due: 7,
  convocation_id: null,
  classes_ended: false,
  ...overrides,
})

beforeEach(() => {
  world = {
    sessions: new Map([[SESSION_ID, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW }]]),
    users: [makeUser()],
    assignments: [],
  }
  asRole("docente")
  inProgress = process()
  latest = process()
  convocation = null
  teacherSyllabi = []
  finalized = null
  calls = []
  template = officialTemplate()
  setup = {
    activeFaculty: true,
    facultiesWithoutLogo: [],
    activeCareers: 2,
    withoutCoordinator: 0,
    roles: ["coordinador", "bibliotecario"],
    processExists: true,
    hasDocument: true,
    counts: { total: 13, approved: 1, notStarted: 8, inReview: 3 },
    readiness: {
      subjectsCount: 2,
      scheduledSubjectIds: SUBJECTS,
      scheduledWithParallels: 2,
      parallelTotal: 2,
      parallelsWithTeacher: 1,
    },
    activeTeacher: true,
    careerDocuments: { required: 0, missing: [] },
    institutionalDocuments: { required: 0, missing: [] },
  }
})

describe("dashboard deadline", () => {
  it("shows the teacher the nearest open deadline", async () => {
    teacherSyllabi = [
      { convocation: { id: "late", state: "en_curso" }, process: process({ dueOn: "2026-12-10" }), dueAt: 2000 },
      { convocation: { id: CONVOCATION, state: "en_curso" }, process: process(), dueAt: 1000 },
    ]
    const response = await call(dashboardDeadline, "/api/v1/dashboard/deadline")
    expect(response.status).toBe(200)
    expect(response.text).toBe(
      '{"deadline":{"period":"2026-2","starts_at":"2026-11-01","due_at":"2026-11-30","state":"active","days_until_start":0,"days_until_due":7,"convocation_id":"20000000-0000-4000-8000-000000000001","classes_ended":false}}',
    )
    expect(calls[0]).toBe(`teacher:${golden.userId}:c-1`)
  })

  it("shows the Administración pause, and tells upcoming and overdue apart", async () => {
    teacherSyllabi = [{ convocation: { id: CONVOCATION, state: "en_curso" }, process: process({ state: "pausado" }), dueAt: 1 }]
    expect((await call(dashboardDeadline, "/api/v1/dashboard/deadline")).json).toEqual({ deadline: deadline({ state: "paused", convocation_id: CONVOCATION }) })
    teacherSyllabi = [{ convocation: { id: CONVOCATION, state: "en_curso" }, process: process(), dueAt: 1 }]
    expect((await call(dashboardDeadline, "/api/v1/dashboard/deadline", "2026-10-20")).json?.deadline).toMatchObject({ state: "upcoming", days_until_start: 12, days_until_due: 41 })
    expect((await call(dashboardDeadline, "/api/v1/dashboard/deadline", "2027-03-16")).json?.deadline).toMatchObject({ state: "overdue", days_until_due: 0, classes_ended: true })
  })

  it("shows the teacher a pause, then the last finalized process, without syllabi", async () => {
    inProgress = process({ state: "pausado" })
    convocation = { id: CONVOCATION, state: "en_curso" }
    expect((await call(dashboardDeadline, "/api/v1/dashboard/deadline")).json).toEqual({
      deadline: deadline({ state: "paused", convocation_id: CONVOCATION }),
    })
    inProgress = process()
    expect((await call(dashboardDeadline, "/api/v1/dashboard/deadline")).json?.deadline).toMatchObject({ state: "done", convocation_id: CONVOCATION })
    expect((await call(dashboardDeadline, "/api/v1/dashboard/deadline", "2027-03-16")).json?.deadline).toMatchObject({ state: "done" })
    expect((await call(dashboardDeadline, "/api/v1/dashboard/deadline", "2026-10-20")).json?.deadline).toMatchObject({ state: "upcoming", days_until_start: 12 })
    convocation = { id: CONVOCATION, state: "cerrado" }
    expect((await call(dashboardDeadline, "/api/v1/dashboard/deadline")).json?.deadline).toMatchObject({ state: "closed" })
    inProgress = null
    latest = process({ state: "cerrado" })
    finalized = { id: CONVOCATION, state: "cerrado" }
    expect((await call(dashboardDeadline, "/api/v1/dashboard/deadline")).json).toEqual({ deadline: deadline({ state: "closed", convocation_id: CONVOCATION }) })
    finalized = null
    expect((await call(dashboardDeadline, "/api/v1/dashboard/deadline")).json).toEqual({ deadline: null })
  })

  it("gives Coordination the deadline of its career process, with no pending state of its own", async () => {
    asRole("coordinador")
    expect((await call(dashboardDeadline, "/api/v1/dashboard/deadline")).json).toEqual({ deadline: deadline() })
    expect(calls).toContain(`convocation:c-1:${PROCESS}`)
    convocation = { id: CONVOCATION, state: "en_curso" }
    expect((await call(dashboardDeadline, "/api/v1/dashboard/deadline")).json).toEqual({ deadline: deadline({ convocation_id: CONVOCATION }) })
    latest = null
    expect((await call(dashboardDeadline, "/api/v1/dashboard/deadline")).json).toEqual({ deadline: null })
  })

  it("shows Administration and the library the deadline of the latest process, open or not", async () => {
    asRole("administrador", null)
    expect((await call(dashboardDeadline, "/api/v1/dashboard/deadline")).json).toEqual({ deadline: deadline() })
    latest = process({ state: "pausado" })
    expect((await call(dashboardDeadline, "/api/v1/dashboard/deadline")).json).toEqual({ deadline: deadline({ state: "paused" }) })
    asRole("bibliotecario", null)
    latest = process()
    expect((await call(dashboardDeadline, "/api/v1/dashboard/deadline")).json).toEqual({ deadline: deadline() })
  })
})

describe("dashboard", () => {
  it("serves the library metrics and deadline", async () => {
    asRole("bibliotecario", null)
    const response = await call(dashboardIndex, "/api/v1/dashboard")
    expect(response.status).toBe(200)
    expect(response.json).toEqual({
      metrics: [
        { key: "library_pending", label: "Pendiente", value: 3, suffix: null, hint: "Disponibles para su firma" },
        { key: "library_signed", label: "Aprobado", value: 1, suffix: null, hint: "Firmados por usted" },
      ],
      setup: null,
      deadline: deadline(),
      coordination_convocation: null,
    })
    expect(response.text).toContain('"label":"Pendiente"')
  })

  it("serves the teacher dashboard without metrics", async () => {
    expect((await call(dashboardIndex, "/api/v1/dashboard")).json).toEqual({ metrics: [], setup: null, deadline: deadline({ state: "done" }), coordination_convocation: null })
  })

  it("gives Administration the process metrics and its checklist, without a deadline", async () => {
    asRole("administrador", null)
    const response = await call(dashboardIndex, "/api/v1/dashboard")
    expect(response.status).toBe(200)
    expect(response.json).toEqual({
      metrics: [
        { key: "progress", label: "Avance del proceso", value: 8, suffix: "%", hint: "1 de 13 sílabos aprobados" },
        { key: "with_teacher", label: "Pendientes del docente", value: 9, suffix: null, hint: "8 sin iniciar" },
        { key: "in_review", label: "Pendientes de revisión", value: 3, suffix: null, hint: "En Coordinación o Biblioteca" },
      ],
      setup: {
        title: "Antes de empezar",
        intro: "Para abrir se exigen el logo de cada facultad, la plantilla y los documentos institucionales obligatorios; el proceso se abre en todas las carreras activas.",
        done: 6,
        total: 6,
        started: true,
        ready: true,
        steps: [
          { key: "faculties", label: "Registrar las facultades", hint: "Cargue el logo de cada facultad; va en el encabezado del sílabo.", done: true, action: null },
          { key: "careers", label: "Registrar las carreras", hint: "Cada carrera pertenece a una facultad. Puede importarlas desde Excel.", done: true, action: null },
          { key: "accounts", label: "Crear las cuentas de coordinación y de biblioteca", hint: "Al menos una de cada una, también por importación desde Excel. Los docentes los crea cada Coordinación.", done: true, action: null },
          { key: "coordinators", label: "Asignar un coordinador a cada carrera", hint: "Todas las carreras tienen coordinador.", done: true, action: null },
          { key: "template", label: "Configurar la plantilla del sílabo", hint: TEMPLATE_HINT, done: true, action: null },
          {
            key: "process",
            label: "Abrir el proceso de sílabos",
            hint: "Desde Periodos académicos, indique las fechas del periodo académico y, dentro de ellas, las de elaboración y entrega. Se abre en todas las carreras activas.",
            done: true,
            action: null,
          },
        ],
      },
      deadline: null,
      coordination_convocation: null,
    })
    expect(response.text).toContain('"hint":"1 de 13 sílabos aprobados"')
    expect(calls).toContain(`counts:${PROCESS}`)
  })

  it("tells Administration how the last process ended when none is in progress, and sends no metrics when there has never been one", async () => {
    asRole("administrador", null)
    const metrics = async () => (await call(dashboardIndex, "/api/v1/dashboard")).json?.metrics
    inProgress = null
    latest = process({ state: "cerrado" })
    expect(await metrics()).toEqual([
      { key: "progress", label: "Avance del proceso", value: 8, suffix: "%", hint: "1 de 13 sílabos aprobados" },
      { key: "with_teacher", label: "Pendientes del docente", value: 9, suffix: null, hint: "8 sin iniciar" },
      { key: "in_review", label: "Pendientes de revisión", value: 3, suffix: null, hint: "Quedaron en Coordinación o Biblioteca" },
    ])
    expect(calls).toContain(`counts:${PROCESS}`)
    latest = null
    expect(await metrics()).toEqual([])
  })

  it("says what the teacher still has when everything was started, and that nothing is pending when it is so", async () => {
    asRole("administrador", null)
    const hints = async () => ((await call(dashboardIndex, "/api/v1/dashboard")).json?.metrics as { value: number; hint: string }[]).slice(1).map(({ value, hint }) => [value, hint])
    setup.counts = { total: 5, approved: 2, notStarted: 0, inReview: 0 }
    expect(await hints()).toEqual([[3, "En borrador, corrección o firma"], [0, "Sin pendientes"]])
    latest = process({ state: "cerrado" })
    expect(await hints()).toEqual([[3, "Quedaron en borrador, corrección o firma"], [0, "Sin pendientes"]])
    setup.counts = { total: 5, approved: 5, notStarted: 0, inReview: 0 }
    expect(await hints()).toEqual([[0, "Sin pendientes"], [0, "Sin pendientes"]])
  })

  it("keeps the template step pending until the template can be used, and says what is missing", async () => {
    asRole("administrador", null)
    const templateStep = async () => ((await call(dashboardIndex, "/api/v1/dashboard")).json?.setup as { steps: Record<string, unknown>[] }).steps[4]
    template = null
    expect(await templateStep()).toMatchObject({ done: false, hint: TEMPLATE_HINT })
    template = { ...officialTemplate(), sections: [] }
    expect(await templateStep()).toMatchObject({ done: false, hint: TEMPLATE_HINT })
    template = officialTemplate()
    setup.hasDocument = false
    expect(await templateStep()).toMatchObject({ done: false, hint: "Guarde primero el documento de la plantilla." })
    setup.processExists = false
    expect(((await call(dashboardIndex, "/api/v1/dashboard")).json?.setup as { done: number }).done).toBe(4)
  })

  it("does not claim an active coordination without careers, and offers to open the process only when every step is done", async () => {
    asRole("administrador", null)
    const steps = async () => ((await call(dashboardIndex, "/api/v1/dashboard")).json?.setup as { steps: Record<string, unknown>[] }).steps
    setup.processExists = false
    setup.activeCareers = 0
    expect((await steps())[3]).toMatchObject({ done: false, hint: "Primero registre las carreras." })
    expect((await steps())[3].done).toBe(false)
    setup.activeCareers = 3
    setup.withoutCoordinator = 1
    expect((await steps())[3]).toMatchObject({ done: false, hint: "Sin coordinador: 1 de 3 carreras. No impide abrir." })
    expect((await steps())[5]).toMatchObject({ done: false, action: "open_process" })
    setup.withoutCoordinator = 0
    expect((await steps())[5]).toMatchObject({ done: false, action: "open_process" })
  })

  it("does not let the process open while a faculty has no logo, and says which ones", async () => {
    asRole("administrador", null)
    setup.processExists = false
    const body = async () => (await call(dashboardIndex, "/api/v1/dashboard")).json?.setup as { started: boolean; ready: boolean; steps: Record<string, unknown>[] }
    setup.facultiesWithoutLogo = ["Ciencias de la Salud"]
    const one = await body()
    expect(one).toMatchObject({ started: false, ready: false })
    expect(one.steps[0]).toMatchObject({ key: "faculties", done: false, hint: "Falta el logo de la facultad «Ciencias de la Salud». Súbalo en «Facultades» para abrir el proceso de sílabos." })
    expect(one.steps[5]).toMatchObject({ key: "process", done: false, action: null })
    setup.facultiesWithoutLogo = ["Agropecuarias", "Educación", "Jurisprudencia"]
    expect((await body()).steps[0].hint).toBe("Falta el logo de las facultades «Agropecuarias», «Educación» y «Jurisprudencia». Súbalos en «Facultades» para abrir el proceso de sílabos.")
    setup.facultiesWithoutLogo = []
    const complete = await body()
    expect(complete.ready).toBe(true)
    expect(complete.steps[5]).toMatchObject({ key: "process", action: "open_process" })
  })

  it("still lets the process open before any faculty is registered", async () => {
    asRole("administrador", null)
    setup.processExists = false
    setup.activeFaculty = false
    const body = (await call(dashboardIndex, "/api/v1/dashboard")).json?.setup as { ready: boolean; steps: Record<string, unknown>[] }
    expect(body.ready).toBe(true)
    expect(body.steps[0]).toMatchObject({ key: "faculties", done: false })
  })

  it("gives Coordination its checklist in dependency order, its deadline and its convocation", async () => {
    asRole("coordinador")
    inProgress = process({ startsOn: "2026-11-25", dueOn: "2026-12-02" })
    const response = await call(dashboardIndex, "/api/v1/dashboard")
    expect(response.status).toBe(200)
    const body = response.json as unknown as DashboardBody
    expect(body.metrics).toEqual([])
    expect(body.setup.steps.map((item) => item.key)).toEqual(["curriculum", "scheduled_subjects", "teachers", "parallels"])
    expect(body.setup.steps[1].hint).toBe("Registre las materias que se impartirán en 2026-2.")
    expect(body.setup.steps[3]).toMatchObject({ key: "parallels", done: false, hint: "1 de 2 paralelos tienen un docente vigente. No impide empezar." })
    expect(body.setup.total).toBe(4)
    expect(body.setup).toMatchObject({ title: "Antes de empezar", started: false })
    expect(body.deadline).toEqual(deadline({ state: "upcoming", starts_at: "2026-11-25", due_at: "2026-12-02", days_until_start: 2, days_until_due: 9 }))
    expect(body.coordination_convocation).toEqual({ process_id: PROCESS, period: "2026-2", convocation_id: null, state: null, process_open: true })
    expect(calls).toContain("readiness:c-1")
    expect(calls).toContain(`convocation:c-1:${PROCESS}`)
  })

  it("reminds Coordination of the required documents of its career, without stopping anything", async () => {
    const steps = async () => ((await call(dashboardIndex, "/api/v1/dashboard")).json?.setup as { steps: Record<string, unknown>[] }).steps
    asRole("coordinador")
    setup.careerDocuments = { required: 3, missing: ["Guía", "Proyecto"] }
    expect((await steps()).at(-1)).toMatchObject({ key: "documents", label: "Subir los documentos de la carrera", done: false, hint: "1 de 3 obligatorios subidos. No impide empezar." })
    setup.careerDocuments = { required: 3, missing: [] }
    expect((await steps()).at(-1)).toMatchObject({ key: "documents", done: true, hint: "3 de 3 obligatorios subidos." })
  })

  it("does not let the process open while a required institutional document is missing, and says which ones", async () => {
    asRole("administrador", null)
    setup.processExists = false
    const body = async () => (await call(dashboardIndex, "/api/v1/dashboard")).json?.setup as { ready: boolean; steps: Record<string, unknown>[] }
    const documents = async () => (await body()).steps.find((item) => item.key === "documents")
    expect([(await body()).ready, await documents()]).toEqual([true, undefined])

    setup.institutionalDocuments = { required: 2, missing: ["Reglamento de evaluación"] }
    const pending = await body()
    expect(pending.ready).toBe(false)
    expect(await documents()).toMatchObject({ label: "Subir los documentos institucionales", done: false, hint: "Falta el documento «Reglamento de evaluación». Súbalo en «Documentos de apoyo» para abrir el proceso de sílabos." })
    expect(pending.steps.at(-1)).toMatchObject({ key: "process", action: null })

    setup.institutionalDocuments = { required: 2, missing: ["Estatuto", "Reglamento de evaluación"] }
    expect((await documents())?.hint).toBe("Faltan los documentos «Estatuto» y «Reglamento de evaluación». Súbalos en «Documentos de apoyo» para abrir el proceso de sílabos.")

    setup.institutionalDocuments = { required: 2, missing: [] }
    const complete = await body()
    expect(complete.ready).toBe(true)
    expect(await documents()).toMatchObject({ done: true, hint: "2 de 2 obligatorios subidos." })
    expect(complete.steps.at(-1)).toMatchObject({ key: "process", action: "open_process" })
  })

  it("no longer lists completing the career project among Coordination's pending steps", async () => {
    asRole("coordinador")
    template = goldenTemplate()
    const setupBody = (await call(dashboardIndex, "/api/v1/dashboard")).json?.setup as { steps: Record<string, unknown>[]; total: number; done: number }
    expect(setupBody.steps.map((item) => item.label)).not.toContain("Completar el proyecto de carrera")
    expect(setupBody.total).toBe(setupBody.steps.length)
    expect(setupBody.done).toBe(setupBody.steps.filter((item) => item.done).length)
  })

  it("calls Coordination's checklist «Pendientes» once Administration opened its career, with no step to open it", async () => {
    asRole("coordinador")
    convocation = { id: CONVOCATION, state: "en_curso" }
    const body = (await call(dashboardIndex, "/api/v1/dashboard")).json as unknown as DashboardBody
    expect(body.setup).toMatchObject({ title: "Pendientes", started: true, done: 3, total: 4 })
    expect(body.setup.steps.every((item) => item.action === null)).toBe(true)
    expect(body.deadline).toEqual(deadline({ convocation_id: CONVOCATION }))
    expect(body.coordination_convocation).toEqual({ process_id: PROCESS, period: "2026-2", convocation_id: CONVOCATION, state: "en_curso", process_open: true })
  })

  it("waits for Administration without a process in progress", async () => {
    asRole("coordinador")
    inProgress = null
    const body = (await call(dashboardIndex, "/api/v1/dashboard")).json as unknown as DashboardBody
    expect(body.deadline).toBeNull()
    expect(body.coordination_convocation).toBeNull()
    expect(body.setup.steps[1].hint).toBe("Disponible cuando Administración abra el proceso de sílabos.")
    expect(body.setup).toMatchObject({ title: "Antes de empezar", started: false })
  })

  it("answers Laravel's model 404 for a missing career and uses the official definition for a template without one", async () => {
    asRole("coordinador")
    setup.readiness = null
    const missing = await call(dashboardIndex, "/api/v1/dashboard")
    expect(missing.status).toBe(404)
    expect(missing.text).toContain("No se encontró el registro.")
    asRole("administrador", null)
    template = officialTemplate()
    expect((await call(dashboardIndex, "/api/v1/dashboard")).status).toBe(200)
  })

  it("asks for an active role", async () => {
    world.assignments = []
    world.sessions.set(SESSION_ID, { payload: sessionPayload(loggedInAttributes({ active_role_assignment_id: undefined })), lastActivity: NOW })
    expect((await call(dashboardIndex, "/api/v1/dashboard")).status).toBe(409)
    expect((await call(dashboardDeadline, "/api/v1/dashboard/deadline")).status).toBe(409)
  })
})
