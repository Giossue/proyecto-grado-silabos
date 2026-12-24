// @vitest-environment node
import "reflect-metadata"
import { Test } from "@nestjs/testing"
import type { NestExpressApplication } from "@nestjs/platform-express"
import request from "supertest"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import golden from "../../server/http/__fixtures__/laravel-golden.json"
import type { AssistantUsageRepository, ChatRow, UsageFilters } from "../../server/ai/usageListing"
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
const CHAT = "c0000000-0000-4000-8000-000000000001"
const CAREER = "a0000000-0000-4000-8000-000000000001"
const row: ChatRow = { id: CHAT, teacher: "Rosa", subject: "Redes", code: "SW-701", parallel: "A", career: "Software", faculty: null, period: "2026", questions: 1, usd: 0.01, startedAt: "x", lastAt: "x", state: "abierto", reason: null, endedAt: null }

let app: NestExpressApplication
let sessions: FakeWorld
let asked: UsageFilters[]

const usage: AssistantUsageRepository = {
  chats: async (filters) => (asked.push(filters), { total: 1, items: [row] }),
  spending: async () => ({ total: 0, items: [] }),
  totals: async () => ({ chats: 1, questions: 1, usd: 0.01 }),
  spendingTotals: async () => ({ chats: 1, questions: 1, usd: 0.02, asked: 0.01 }),
  spendingSeries: async () => [],
  firstSpending: async () => null,
  options: async (teacherId) => ({ periods: [], faculties: [], careers: [], teacher: teacherId === null ? null : { id: teacherId, name: "Rosa" } }),
  chat: async (id) => (id === CHAT ? { ...row, messages: [] } : null),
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
  it("lists the chats and the spending with the filters of the address, and opens one chat", async () => {
    const chats = await get(`/chats?career=${CAREER}&q=redes`)
    expect([chats.status, chats.body.chats.data[0].teacher, asked[0]]).toEqual([200, "Rosa", { search: "redes", periodId: null, facultyId: null, careerId: CAREER, teacherId: null, state: null }])
    expect((await get("/spending?group=docente")).body).toMatchObject({ group: "docente", spending: { data: [] } })
    expect((await get("/spending/summary?range=7")).body).toMatchObject({ range: "7", totals: { questions: 1, cost_usd: 0.02 }, series: { length: 7 } })
    expect((await get("/balance")).body).toEqual({ balance: { provider: "DeepSeek", amount: 4.2, currency: "USD", days: null } })
    expect((await get(`/chats/${CHAT}`)).body).toMatchObject({ chat: { id: CHAT }, messages: [] })
  })

  it("refuses filters that are not valid and says when the chat does not exist", async () => {
    expect((await get("/chats?career=software")).status).toBe(422)
    expect((await get("/chats?teacher=rosa")).status).toBe(422)
    expect((await get("/chats?state=borrado")).status).toBe(422)
    expect((await get("/chats?state=silabo_eliminado")).status).toBe(200)
    expect((await get("/spending?group=correo")).status).toBe(422)
    expect((await get("/spending/summary?range=5")).status).toBe(422)
    expect((await get("/chats/c0000000-0000-4000-8000-000000000009")).status).toBe(404)
    expect((await get("/chats/otro")).status).toBe(404)
  })

  it("is only for Administration: nobody else reads the chats of the teachers", async () => {
    for (const role of ["docente", "coordinador", "bibliotecario"]) {
      sessions = signedAs(role)
      for (const path of ["/chats", "/spending", "/spending/summary", "/balance", `/chats/${CHAT}`]) expect((await get(path)).status, `${role} ${path}`).toBe(403)
    }
    expect((await get("/chats", false)).status).toBe(401)
    expect(asked).toEqual([])
  })
})
