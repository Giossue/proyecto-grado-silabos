// @vitest-environment node
import "reflect-metadata"
import { Test } from "@nestjs/testing"
import type { NestExpressApplication } from "@nestjs/platform-express"
import request from "supertest"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import golden from "../../server/http/__fixtures__/laravel-golden.json"
import type { AssistantUsageRepository, ThreadRow } from "../../server/ai/usageByCareer"
import { fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../../server/auth/testing"
import { createRateLimiter } from "../../server/http/throttle"
import { configureApi } from "../../bootstrap"
import { WebResponseExpressAdapter } from "../../common/http/web-response.adapter"
import { PrismaService } from "../../prisma/prisma.service"
import { AuthModule } from "../auth/auth.module"
import { AUTH_BRIDGE, RATE_LIMITER } from "../auth/auth.tokens"
import { FallbackModule } from "../fallback/fallback.module"
import { AssistantUsageModule } from "./assistant-usage.module"
import { ASSISTANT_BALANCE, ASSISTANT_USAGE } from "./assistant-usage.tokens"

const COOKIE = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const BASE = "/api/v1/admin/assistant"
const TEACHER = "b0000000-0000-4000-8000-000000000001"
const PARALLEL = "d0000000-0000-4000-8000-000000000001"
const CAREER = "a0000000-0000-4000-8000-000000000001"
const PERIOD = "e0000000-0000-4000-8000-000000000001"
const CONVERSATION = `/usage/teachers/${TEACHER}/parallels/${PARALLEL}/periods/${PERIOD}`
const thread: ThreadRow = { teacherId: TEACHER, teacher: "Rosa", parallelId: PARALLEL, periodId: PERIOD, period: "2026", subject: "Redes", parallel: "A", career: "Software", careerCode: "SW", questions: 1, usd: 0.01, lastAt: "x" }

let app: NestExpressApplication
let sessions: FakeWorld
let asked: (string | null)[]

const usage: AssistantUsageRepository = {
  spending: async () => ({ total: 0, items: [] }),
  spendingTotals: async () => ({ chats: 1, questions: 1, teachers: 1, usd: 0.02, asked: 0.01 }),
  spendingSeries: async () => [],
  firstSpending: async () => null,
  periods: async () => [],
  careers: async (periodId) => (asked.push(periodId), [{ id: CAREER, code: "SW", name: "Software", faculty: "Ciencias", teachers: 1, questions: 1, documents: 0, usd: 0.01, lastAt: "x" }]),
  career: async (code) => (code === "SW" ? { id: CAREER, code: "SW", name: "Software", faculty: "Ciencias" } : null),
  threads: async () => [thread],
  documents: async () => [],
  teacher: async (id) => (id === TEACHER ? { id, name: "Rosa" } : null),
  conversation: async (teacher) => (teacher === TEACHER ? [{ id: "c", startedAt: "x", state: "abierto", reason: null, endedAt: null, messages: [] }] : []),
}

const signedAs = (role: string): FakeWorld => ({
  sessions: new Map([[golden.sessionId, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW }]]),
  users: [makeUser()],
  assignments: [makeAssignment({ role, careerId: role === "administrador" ? null : CAREER, careerLabel: null })],
})

const liveBridge = new Proxy({} as ReturnType<typeof fakeDeps>, {
  get: (_target, property) => (sessions === undefined ? undefined : (fakeDeps(sessions) as unknown as Record<string | symbol, unknown>)[property]),
})

beforeEach(() => {
  sessions = signedAs("administrador")
  asked = []
})

beforeAll(async () => {
  vi.stubEnv("APP_KEY", `base64:${Buffer.alloc(32).toString("base64")}`)
  const moduleRef = await Test.createTestingModule({ imports: [AuthModule, AssistantUsageModule, FallbackModule] })
    .overrideProvider(AUTH_BRIDGE)
    .useValue(liveBridge)
    .overrideProvider(RATE_LIMITER)
    .useValue(createRateLimiter())
    .overrideProvider(PrismaService)
    .useValue({})
    .overrideProvider(ASSISTANT_USAGE)
    .useValue(usage)
    .overrideProvider(ASSISTANT_BALANCE)
    .useValue(async () => ({ provider: "DeepSeek", amount: 4.2, currency: "USD" }))
    .compile()
  app = moduleRef.createNestApplication<NestExpressApplication>(new WebResponseExpressAdapter(), { bodyParser: false })
  configureApi(app)
  await app.init()
})

afterAll(async () => {
  await app?.close()
  vi.unstubAllEnvs()
})

const get = (path: string, signedIn = true) => {
  const pending = request(app.getHttpServer()).get(`${BASE}${path}`).set("accept", "application/json").set("referer", "http://localhost:3000/admin").set("host", "localhost:3000")
  return signedIn ? pending.set("cookie", COOKIE) : pending
}

describe("the use of the assistant served to Administration", () => {
  it("lists the careers, opens one with its summary, a teacher and what was asked in a subject, and gives the spending", async () => {
    const careers = await get(`/usage?period=${PERIOD}`)
    expect([careers.status, careers.body.careers[0].name, asked]).toEqual([200, "Software", [PERIOD]])
    expect((await get("/usage/careers/SW")).body).toMatchObject({ career: { code: "SW" }, threads: [{ teacher: "Rosa", subject: "Redes" }], documents: [] })
    expect((await get("/usage/careers/institucional")).body).toMatchObject({ career: null, threads: [] })
    expect((await get("/usage/careers/SW/summary?range=7")).body).toMatchObject({ career: { code: "SW" }, summary: { range: "7", series: { length: 7 } }, people: [] })
    expect((await get(`/usage/teachers/${TEACHER}`)).body).toMatchObject({ teacher: { name: "Rosa" }, threads: [{ parallel_id: PARALLEL }] })
    expect((await get(CONVERSATION)).body).toMatchObject({ chats: [{ id: "c", messages: [] }] })
    expect((await get("/spending?group=docente")).body).toMatchObject({ group: "docente", spending: { data: [] } })
    expect((await get("/spending/summary?range=7")).body).toMatchObject({ range: "7", totals: { questions: 1, cost_usd: 0.02 }, series: { length: 7 } })
    expect((await get("/balance")).body).toEqual({ balance: { provider: "DeepSeek", amount: 4.2, currency: "USD", days: null } })
  })

  it("refuses filters that are not valid and says when the career, the teacher or the chats do not exist", async () => {
    for (const path of ["/usage?period=2026", "/usage/careers/SW/summary?range=5", "/spending?group=correo", "/spending/summary?range=5"]) expect((await get(path)).status, path).toBe(422)
    for (const path of ["/usage/careers/otra", "/usage/careers/otra/summary", `/usage/teachers/${CAREER}`, "/usage/teachers/otro", CONVERSATION.replace(TEACHER, CAREER), CONVERSATION.replace(PARALLEL, "otro"), "/chats"]) expect((await get(path)).status, path).toBe(404)
  })

  it("is only for Administration: nobody else reads what the teachers asked", async () => {
    const paths = ["/usage", "/usage/careers/SW", "/usage/careers/SW/summary", `/usage/teachers/${TEACHER}`, CONVERSATION, "/spending", "/spending/summary", "/balance"]
    for (const role of ["docente", "coordinador", "bibliotecario"]) {
      sessions = signedAs(role)
      for (const path of paths) expect((await get(path)).status, `${role} ${path}`).toBe(403)
    }
    for (const path of paths) expect((await get(path, false)).status, path).toBe(401)
    expect(asked).toEqual([])
  })
})
