// @vitest-environment node
import "reflect-metadata"
import { Test } from "@nestjs/testing"
import type { NestExpressApplication } from "@nestjs/platform-express"
import request from "supertest"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { answerDocuments } from "@silabos/shared/lib/formDocuments"
import golden from "../http/__fixtures__/laravel-golden.json"
import { fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { createRateLimiter } from "../http/throttle"
import { configureApi } from "../../bootstrap"
import { WebResponseExpressAdapter } from "../../common/http/web-response.adapter"
import { PrismaService } from "../../prisma/prisma.service"
import { AuthModule } from "../../modules/auth/auth.module"
import { AUTH_BRIDGE, RATE_LIMITER } from "../../modules/auth/auth.tokens"
import { FallbackModule } from "../../modules/fallback/fallback.module"
import { SyllabusModule } from "../../modules/syllabus/syllabus.module"
import { SYLLABUS_DETAIL_DEPS, SYLLABUS_VERSION_DEPS } from "../../modules/syllabus/syllabus.tokens"
import { formTemplate, storedForm } from "../configuration/formTemplate"
import { fakeTemplateStore, goldenTemplate } from "../configuration/testing"
import type { DraftStartTx } from "./draftStart"
import type { DetailSyllabus, SyllabusDetailDeps, SyllabusDetailStore } from "./syllabusDetail"
import type { StoredVersion } from "./syllabusVersionStore"
import type { SyllabusVersionDeps } from "./syllabusVersions"

const COOKIE = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const CAREER = "c0000000-0000-4000-8000-000000000001"
const SYLLABUS = "50000000-0000-4000-8000-000000000001"
const [WRITING, LEFT, OTHERS] = ["01", "02", "03"].map((end) => `90000000-0000-4000-8000-0000000000${end}`) as [string, string, string]
const PATH = `/api/v1/teacher/syllabi/${SYLLABUS}/versions`

const question = (clave: string, nombre: string, rest: Record<string, unknown>) => ({ clave, nombre, obligatoria: false, ...rest })
const text = (value: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: value }] }] })
const formOf = (...preguntas: unknown[]) => ({ secciones: [{ clave: "datos", titulo: "Datos generales", preguntas }] })
const TEMA = question("tema", "Tema", { tipo: "corta" })
const RESUMEN = question("resumen", "Resumen", { tipo: "parrafo" })
const ENTREGA = question("entrega", "Entrega", { tipo: "fecha" })
const MODALIDAD = question("modalidad", "Modalidad", { tipo: "desplegable", ajustes: { opciones: ["Presencial", "En línea"] } })
const NOW_FORM = formOf(TEMA, RESUMEN, ENTREGA, MODALIDAD)
const OLD_FORM = formOf(question("tema_viejo", "Tema", { tipo: "corta" }), RESUMEN, ENTREGA, { ...MODALIDAD, ajustes: { opciones: ["Presensial", "En línea"] } }, question("retirada", "Pregunta retirada", { tipo: "corta" }))

let app: NestExpressApplication
let sessions: FakeWorld
let facts: DetailSyllabus
let answers: Record<string, unknown>
let versions: (StoredVersion & { owner: string; syllabus: string | null })[]
let log: string[]
let started: boolean

const version = (overrides: Partial<StoredVersion & { owner: string; syllabus: string | null }> = {}) => ({
  id: WRITING,
  savedAt: Date.UTC(2026, 11, 20, 14) / 1000,
  reason: "avance" as const,
  subject: "Biología",
  parallel: "A",
  period: "2026-2",
  answers: { tema: "Redes", resumen: text("Lo de antes") },
  form: NOW_FORM,
  sameProcess: true,
  owner: golden.userId,
  syllabus: SYLLABUS,
  ...overrides,
})

const mine = (userId: string) => versions.filter(({ owner }) => owner === userId)
const detail: SyllabusDetailStore = {
  syllabus: async (id) => (id === SYLLABUS ? facts : null),
  teachers: async () => ["Ana Pérez"],
  values: async () => answerDocuments(storedForm(NOW_FORM), answers),
  revisions: async () => [],
  history: async () => [],
  revisionSnapshot: async () => null,
  signedFacts: async () => ({ coordination: null, verification: null }),
  reviewComments: async () => [],
  signatures: async () => [],
  copySources: async () => [],
  identification: async () => ({ context: {}, parallelCode: "A", parallelShift: "matutina", teachers: [], formation: null, campus: null, corequisites: null }),
}
const logos = { faculty: async (id: string) => ({ id, logo: null }) }
const templates = () => fakeTemplateStore({ template: formTemplate(goldenTemplate(), storedForm(NOW_FORM)) })

const tx = (): DraftStartTx => ({
  detail,
  templateStore: templates(),
  logos,
  lockSyllabus: async (id) => ({ id, state: facts.state, version: facts.version, subjectId: facts.subjectId, started }),
  previousAnswers: async () => null,
  version: async (id, _syllabusId, userId) => mine(userId).find((item) => item.id === id) ?? null,
  keepVersion: async (_id, reason, _now, person) => void log.push(`keep:${reason}:${person === golden.userId}:${JSON.stringify(answers)}`),
  templateForm: async () => NOW_FORM,
  storedAnswers: async () => structuredClone(answers),
  saveAnswers: async (_id, saved) => {
    log.push("save")
    answers = saved
  },
  start: async () => undefined,
  copied: async (_id, next, _now, state) => {
    log.push(`state:${state}`)
    facts = { ...facts, version: next, state }
  },
})

const bridge = () => fakeDeps(sessions)
const versionDeps = (): SyllabusVersionDeps => ({
  bridge: bridge(),
  store: detail,
  today: () => "2026-12-21",
  now: () => NOW,
  transaction: (work) => work(tx()),
  versions: {
    versions: async (_id, userId) => mine(userId),
    version: async (id, _syllabusId, userId) => mine(userId).find((item) => item.id === id) ?? null,
    keptOnLeaving: async () => [],
    keptVersion: async (id, userId) => mine(userId).find((item) => item.id === id) ?? null,
  },
  current: { templateForm: async () => NOW_FORM, storedAnswers: async () => structuredClone(answers) },
})
const detailDeps = (): SyllabusDetailDeps => ({ bridge: bridge(), store: detail, templates: templates(), logos, today: () => "2026-12-21" })

function live<T extends object>(pick: () => T): T {
  return new Proxy({} as T, {
    get: (_target, property) => {
      if (sessions === undefined) return undefined
      const value = (pick() as Record<string | symbol, unknown>)[property]
      return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(pick()) : value
    },
  })
}

beforeEach(() => {
  sessions = {
    sessions: new Map([[golden.sessionId, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW }]]),
    users: [makeUser()],
    assignments: [makeAssignment({ role: "docente", careerId: CAREER })],
  }
  facts = {
    id: SYLLABUS,
    state: "borrador",
    visibleStatus: "borrador",
    careerId: CAREER,
    convocationState: "en_curso",
    processState: "en_curso",
    dueOn: "2099-12-31",
    currentTeacher: true,
    writtenByUser: true,
    hasLibrarySubmission: false,
    subjectId: "a0000000-0000-4000-8000-000000000001",
    convocationId: "b0000000-0000-4000-8000-000000000001",
    subject: "Biología",
    code: "C2",
    parallel: "A",
    career: "Software",
    period: "2026-2",
    startedAt: "2026-11-20T14:00:00+00:00",
    savedAt: "2026-12-20T14:00:00+00:00",
    version: 7,
    context: {},
  }
  answers = { tema: "Redes", resumen: text("Lo de hoy"), entrega: "2026-12-11" }
  versions = [version(), version({ id: LEFT, reason: "cambio_docente", parallel: "B", syllabus: null }), version({ id: OTHERS, owner: "otra" })]
  log = []
  started = true
})

beforeAll(async () => {
  vi.stubEnv("APP_KEY", `base64:${Buffer.alloc(32).toString("base64")}`)
  vi.stubEnv("REDIS_URL", "redis://127.0.0.1:6399/15")
  const moduleRef = await Test.createTestingModule({ imports: [AuthModule, SyllabusModule, FallbackModule] })
    .overrideProvider(AUTH_BRIDGE)
    .useValue(live(bridge))
    .overrideProvider(RATE_LIMITER)
    .useValue(createRateLimiter())
    .overrideProvider(PrismaService)
    .useValue({})
    .overrideProvider(SYLLABUS_DETAIL_DEPS)
    .useValue(live(detailDeps))
    .overrideProvider(SYLLABUS_VERSION_DEPS)
    .useValue(live(versionDeps))
    .compile()
  app = moduleRef.createNestApplication<NestExpressApplication>(new WebResponseExpressAdapter(), { bodyParser: false })
  configureApi(app)
  await app.init()
})

afterAll(async () => {
  await app?.close()
  vi.unstubAllEnvs()
})

function call(method: "get" | "post", path: string, body?: unknown) {
  const pending = request(app.getHttpServer())[method](path).set("accept", "application/json").set("referer", "http://localhost:3000/docente").set("host", "localhost:3000").set("x-csrf-token", golden.csrfToken).set("cookie", COOKIE)
  return body === undefined ? pending : pending.set("content-type", "application/json").send(JSON.stringify(body))
}

const restore = (id: string, body: unknown) => call("post", `${PATH}/${id}/restore`, body)
type ShownAnswer = { key: string; label: string; document: unknown; question: string | null; same: boolean }
const answersOf = (body: { version: { sections: { title: string; answers: ShownAnswer[] }[] } }) => body.version.sections.flatMap((section) => section.answers)

describe("las versiones anteriores de un sílabo", () => {
  it("se listan solo las propias, sin su contenido", async () => {
    const { status, body } = await call("get", PATH)

    expect(status).toBe(200)
    expect(body.versions).toEqual([
      { id: WRITING, saved_at: "2026-12-20T14:00:00+00:00", reason: "avance", subject: "Biología", parallel: "A", period: "2026-2" },
      { id: LEFT, saved_at: "2026-12-20T14:00:00+00:00", reason: "cambio_docente", subject: "Biología", parallel: "B", period: "2026-2" },
    ])
  })

  it("solo las ve quien lleva el paralelo hoy", async () => {
    facts = { ...facts, currentTeacher: false }

    expect((await call("get", PATH)).status).toBe(403)
    expect((await call("get", `${PATH}/${WRITING}`)).status).toBe(403)
    expect((await restore(WRITING, { version_bloqueo: 7 })).status).toBe(403)
    expect((await call("get", "/api/v1/teacher/syllabi/50000000-0000-4000-8000-000000000099/versions")).status).toBe(404)
  })

  it("muestra lo escrito por secciones y dice qué respuestas ya son iguales a las de hoy", async () => {
    const { body } = await call("get", `${PATH}/${WRITING}`)

    expect(body.version).toMatchObject({ id: WRITING, reason: "avance", sections: [{ title: "Datos generales" }] })
    expect(answersOf(body).map(({ key, label, question: today, same }) => [key, label, today, same])).toEqual([
      ["tema", "Tema", "tema", true],
      ["resumen", "Resumen", "resumen", false],
    ])
    expect(JSON.stringify(answersOf(body)[1].document)).toContain("Lo de antes")
  })

  it("con el formulario de entonces: cada respuesta se lleva a la pregunta de hoy, y la que ya no existe solo se consulta", async () => {
    versions = [version({ form: OLD_FORM, answers: { tema_viejo: "Redes", modalidad: "Presensial", retirada: "Algo" } })]
    const { body } = await call("get", `${PATH}/${WRITING}`)

    expect(answersOf(body).map(({ key, question: today, same }) => [key, today, same])).toEqual([
      ["tema_viejo", "tema", true],
      ["modalidad", "modalidad", false],
      ["retirada", null, false],
    ])
  })

  it("la de otra persona o una que no existe responde 404", async () => {
    for (const id of [OTHERS, "90000000-0000-4000-8000-0000000000ff", "abc"]) {
      expect((await call("get", `${PATH}/${id}`)).status).toBe(404)
      expect((await restore(id, { version_bloqueo: 7 })).status).toBe(404)
      expect((await call("get", `/api/v1/teacher/versions/${id}`)).status).toBe(404)
    }
    expect(log).toEqual([])
  })
})

describe("recuperar una versión anterior", () => {
  it("entera: guarda antes lo que había, devuelve cada respuesta que tenía y no borra lo escrito después", async () => {
    const before = structuredClone(answers)
    const { status, body } = await restore(WRITING, { version_bloqueo: 7 })

    expect([status, body.message]).toEqual([200, "Contenido recuperado."])
    expect(body.syllabus).toMatchObject({ id: SYLLABUS, state: "borrador", version_bloqueo: 8 })
    expect(answers).toEqual({ tema: "Redes", resumen: text("Lo de antes"), entrega: "2026-12-11" })
    expect(log).toEqual([`keep:recuperacion:true:${JSON.stringify(before)}`, "save", "state:borrador"])
  })

  it("una sola respuesta: las demás quedan como están", async () => {
    const { status, body } = await restore(WRITING, { version_bloqueo: 7, pregunta: "resumen" })

    expect([status, body.message]).toEqual([200, "Respuesta recuperada."])
    expect(answers).toEqual({ tema: "Redes", resumen: text("Lo de antes"), entrega: "2026-12-11" })
  })

  it("pasa las respuestas al formulario de hoy", async () => {
    versions = [version({ form: OLD_FORM, answers: { tema_viejo: "Datos", modalidad: "Presensial", retirada: "Algo" } })]
    await restore(WRITING, { version_bloqueo: 7 })

    expect(answers).toEqual({ tema: "Datos", modalidad: "Presencial", resumen: text("Lo de hoy"), entrega: "2026-12-11" })
  })

  it("de otro periodo no trae las fechas", async () => {
    versions = [version({ sameProcess: false, answers: { tema: "Datos", entrega: "2026-05-04" } })]
    await restore(WRITING, { version_bloqueo: 7 })

    expect(answers).toEqual({ tema: "Datos", resumen: text("Lo de hoy"), entrega: "2026-12-11" })
  })

  it("un sílabo con corrección solicitada sigue en corrección, y uno abierto sin escribir pasa a borrador", async () => {
    facts = { ...facts, state: "correccion_solicitada" }
    await restore(WRITING, { version_bloqueo: 7 })
    facts = { ...facts, state: "sin_iniciar", started: true }
    await restore(WRITING, { version_bloqueo: 8 })

    expect(log.filter((entry) => entry.startsWith("state:"))).toEqual(["state:correccion_solicitada", "state:borrador"])
  })

  it("no toca nada si el sílabo cambió en otra ventana, si ya no se puede editar o si la respuesta no cabe", async () => {
    expect((await restore(WRITING, { version_bloqueo: 6 })).body).toMatchObject({ code: "conflicto_version_borrador", version_bloqueo_actual: 7 })
    expect((await restore(WRITING, {})).body.errors).toEqual({ version_bloqueo: ["El campo versión de edición es obligatorio."] })
    expect((await restore(WRITING, { version_bloqueo: 7, pregunta: "retirada" })).body.errors).toEqual({ pregunta: ["Esa respuesta ya no cabe en el formulario actual"] })
    facts = { ...facts, state: "en_revision" }
    expect((await restore(WRITING, { version_bloqueo: 7 })).status).toBe(403)
    expect(log).toEqual([])
  })
})

describe("lo que quedó de un paralelo que ya no está a su cargo", () => {
  it("lo consulta su autor, sin opción de recuperarlo", async () => {
    const { status, body } = await call("get", `/api/v1/teacher/versions/${LEFT}`)

    expect(status).toBe(200)
    expect(body.version).toMatchObject({ id: LEFT, parallel: "B", reason: "cambio_docente" })
    expect(answersOf(body).map(({ key, question: today, same }) => [key, today, same])).toEqual([
      ["tema", null, false],
      ["resumen", null, false],
    ])
  })

  it("no lo ve otro rol", async () => {
    sessions.assignments = [makeAssignment({ role: "coordinador", careerId: CAREER })]

    expect((await call("get", `/api/v1/teacher/versions/${LEFT}`)).status).toBe(403)
  })
})
