// @vitest-environment node
import "reflect-metadata"
import { Test } from "@nestjs/testing"
import type { NestExpressApplication } from "@nestjs/platform-express"
import request from "supertest"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { fakeTemplateStore, goldenTemplate } from "../configuration/testing"
import { createRateLimiter } from "../http/throttle"
import { configureApi } from "../../bootstrap"
import { WebResponseExpressAdapter } from "../../common/http/web-response.adapter"
import { PrismaService } from "../../prisma/prisma.service"
import { AuthModule } from "../../modules/auth/auth.module"
import { AUTH_BRIDGE, RATE_LIMITER } from "../../modules/auth/auth.tokens"
import { FallbackModule } from "../../modules/fallback/fallback.module"
import { SyllabusModule } from "../../modules/syllabus/syllabus.module"
import { DRAFT_FIELD_DEPS, DRAFT_VALIDATION_DEPS } from "../../modules/syllabus/syllabus.tokens"
import type { DraftFieldDeps, DraftSyllabus } from "./draftField"
import type { DraftValidationDeps } from "./draftValidation"

const COOKIE = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const CAREER = "c0000000-0000-4000-8000-000000000001"
const SYLLABUS = "50000000-0000-4000-8000-000000000001"
const PATH = `/api/v1/teacher/syllabi/${SYLLABUS}/answers`

const FORM = {
  secciones: [
    {
      clave: "datos",
      titulo: "Datos",
      preguntas: [
        { clave: "tema", nombre: "Tema", tipo: "corta", obligatoria: true, ia_puede_leer: false },
        { clave: "temas", nombre: "Temas", tipo: "lista", obligatoria: false, ia_puede_leer: true },
      ],
    },
  ],
}

let app: NestExpressApplication
let sessions: FakeWorld
let answers: Record<string, unknown>

const facts: DraftSyllabus = {
  id: SYLLABUS,
  state: "borrador",
  careerId: CAREER,
  convocationState: "abierto",
  processState: "abierto",
  dueOn: "2099-12-31",
  currentTeacher: true,
  writtenByUser: false,
  hasLibrarySubmission: false,
  subjectId: "a0000000-0000-4000-8000-000000000001",
}

function live<T extends object>(pick: () => T): T {
  return new Proxy({} as T, {
    get: (_target, property) => {
      if (sessions === undefined) return undefined
      const value = (pick() as Record<string | symbol, unknown>)[property]
      return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(pick()) : value
    },
  })
}

const liveBridge = live(() => fakeDeps(sessions))
const syllabus = async (id: string) => (id === SYLLABUS ? facts : null)

const fields = live<DraftFieldDeps>(() => ({
  bridge: liveBridge,
  templates: fakeTemplateStore({ template: goldenTemplate(), values: [] }),
  today: () => "2026-11-27",
  now: () => 1_800_000_000,
  newId: () => "01a1c5ba-eeee-7000-8000-000000000001",
  store: {
    syllabus,
    field: async () => null,
    storedValue: async () => null,
    identification: async () => ({ context: {}, parallelCode: null, parallelShift: null, teachers: [], formation: null, campus: null, corequisites: null }),
    transaction: async (work) =>
      work({
        lockSyllabus: async (id) => ({ id, state: "borrador", version: 3, subjectId: facts.subjectId }),
        templateStore: fakeTemplateStore({ template: goldenTemplate(), values: [] }),
        values: async () => new Map(),
        valueExists: async () => false,
        saveValue: async () => undefined,
        saveDeliveryDate: async () => undefined,
        saveDraft: async () => undefined,
        templateForm: async () => FORM,
        storedAnswers: async () => ({ ...answers }),
        saveAnswer: async (_id, clave, value) => {
          if (value === undefined) delete answers[clave]
          else answers[clave] = value
        },
      }),
  },
}))

const validations = live<DraftValidationDeps>(() => ({
  bridge: liveBridge,
  today: () => "2026-11-27",
  store: { syllabus, transaction: () => Promise.reject(new Error("La validación no forma parte de estas rutas.")) },
}))

beforeEach(() => {
  sessions = {
    sessions: new Map([[golden.sessionId, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW }]]),
    users: [makeUser()],
    assignments: [makeAssignment({ role: "docente", careerId: CAREER })],
  }
  answers = { tema: "Redes" }
})

beforeAll(async () => {
  vi.stubEnv("APP_KEY", `base64:${Buffer.alloc(32).toString("base64")}`)
  vi.stubEnv("REDIS_URL", "redis://127.0.0.1:6399/15")
  const moduleRef = await Test.createTestingModule({ imports: [AuthModule, SyllabusModule, FallbackModule] })
    .overrideProvider(AUTH_BRIDGE)
    .useValue(liveBridge)
    .overrideProvider(RATE_LIMITER)
    .useValue(createRateLimiter())
    .overrideProvider(PrismaService)
    .useValue({})
    .overrideProvider(DRAFT_FIELD_DEPS)
    .useValue(fields)
    .overrideProvider(DRAFT_VALIDATION_DEPS)
    .useValue(validations)
    .compile()
  app = moduleRef.createNestApplication<NestExpressApplication>(new WebResponseExpressAdapter(), { bodyParser: false })
  configureApi(app)
  await app.init()
})

afterAll(async () => {
  await app?.close()
  vi.unstubAllEnvs()
})

function call(method: "get" | "head" | "put", path: string, body?: string, signedIn = true) {
  const pending = request(app.getHttpServer())[method](path).set("accept", "application/json").set("referer", "http://localhost:3000/docente").set("host", "localhost:3000").set("x-csrf-token", golden.csrfToken)
  if (signedIn) pending.set("cookie", COOKIE)
  return body === undefined ? pending : pending.set("content-type", "application/json").send(body)
}

describe("the teacher answers routes served by Nest", () => {
  it("show the form and the answers, also to HEAD", async () => {
    const shown = await call("get", PATH)

    expect([shown.status, shown.body]).toEqual([200, { formulario: FORM, respuestas: { tema: "Redes" } }])
    expect((await call("head", PATH)).status).toBe(200)
  })

  it("save the answer from the raw body, without trimming texts or turning lists into objects", async () => {
    const short = await call("put", `${PATH}/tema`, '{"version_bloqueo":3,"valor":"  Redes de datos  "}')
    const list = await call("put", `${PATH}/temas`, '{"version_bloqueo":3,"valor":["  uno ","dos"]}')

    expect([short.status, short.body.clave, short.body.valor]).toEqual([200, "tema", "  Redes de datos  "])
    expect([list.status, list.body.valor]).toEqual([200, ["  uno ", "dos"]])
    expect(answers).toEqual({ tema: "  Redes de datos  ", temas: ["  uno ", "dos"] })
  })

  it("remove the answer sent empty", async () => {
    const cleared = await call("put", `${PATH}/tema`, '{"version_bloqueo":3,"valor":""}')

    expect([cleared.status, cleared.body.valor]).toEqual([200, null])
    expect(answers).toEqual({})
  })

  it("ask for a session and find the syllabus and the question", async () => {
    expect((await call("get", PATH, undefined, false)).status).toBe(401)
    expect((await call("put", `${PATH}/tema`, '{"version_bloqueo":3,"valor":"x"}', false)).status).toBe(401)
    expect((await call("get", "/api/v1/teacher/syllabi/50000000-0000-4000-8000-000000000099/answers")).status).toBe(404)
    const unknown = await call("put", `${PATH}/otra`, '{"version_bloqueo":3,"valor":"x"}')
    expect([unknown.status, unknown.body]).toEqual([404, { message: "La pregunta no existe en el formulario." }])
  })
})
