// @vitest-environment node
import { DEFAULT_INSTRUCTIONS } from "@silabos/shared/lib/assistantInstructions"
import { beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import settingsGolden from "./__fixtures__/system-settings-golden.json"
import { fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { createRateLimiter, type RateLimiter } from "../http/throttle"
import type { SettingsEnvironment } from "./systemSettings"
import { testSystemSettings, updateSystemSettings, type SystemSettingsWriteDeps } from "./systemSettingsWrites"

const SESSION_ID = golden.sessionId
const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(SESSION_ID))}`
const PASSWORD = "Secreta-2026"
const ENVIRONMENT: SettingsEnvironment = {
  NOTIFICATION_EMAILS: "true",
  NOTIFICATION_DIGEST_TIME: "08:00",
  AI_API_KEY: "clave-entorno",
  AI_TIMEOUT: "50",
  CATALOG_DRIVER: "koha",
  KOHA_BASE_URL: "https://biblioteca.ueb.edu.ec",
}

let world: FakeWorld
let stored: Map<string, unknown>
let environment: SettingsEnvironment
let limiter: RateLimiter
let writes: { field: string; value: unknown; actorId: string; at: number }[]
let libraries: () => Promise<unknown[]>

function deps(): SystemSettingsWriteDeps {
  return {
    bridge: fakeDeps(world),
    stored: async () => new Map(stored),
    environment: () => environment,
    limiter,
    verifyPassword: async (plain) => plain === PASSWORD,
    save: async (rows, actorId, at) => {
      for (const row of rows) {
        writes.push({ field: row.field, value: row.value, actorId, at })
        stored.set(row.field, row.value)
      }
    },
    libraries: () => libraries(),
  }
}

function request(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`http://localhost:3000${path}`, {
    method,
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      referer: "http://localhost:3000/configuracion/sistema",
      cookie,
      "x-csrf-token": golden.csrfToken,
      ...headers,
    },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  })
}

async function update(section: string, body: unknown, headers: Record<string, string> = {}) {
  const response = await updateSystemSettings(request("PUT", `/api/v1/admin/system-settings/${section}`, body, headers), section, deps())
  const text = await response.text()
  return { status: response.status, text, json: JSON.parse(text) as Record<string, unknown>, headers: response.headers }
}

async function probe() {
  const response = await testSystemSettings(request("POST", "/api/v1/admin/system-settings/biblioteca/test"), deps())
  return { status: response.status, json: JSON.parse(await response.text()) as Record<string, unknown> }
}

beforeEach(() => {
  world = {
    sessions: new Map([[SESSION_ID, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW }]]),
    users: [makeUser()],
    assignments: [makeAssignment({ role: "administrador", careerId: null, careerLabel: null })],
  }
  stored = new Map()
  environment = { ...ENVIRONMENT }
  limiter = createRateLimiter()
  writes = []
  libraries = async () => [{ code: "BC" }, { code: "BG" }]
})

describe("PUT admin/system-settings/{section}", () => {
  it.each(settingsGolden.validation.map((sample, index) => [index, sample] as const))("matches UpdateSystemSettingsRequest case %i", async (_, sample) => {
    const response = await update(sample.section, sample.input)
    if (sample.settings === null) {
      expect(response.status).toBe(422)
      expect(response.json.errors).toEqual(sample.errors)
      expect(writes).toEqual([])
      return
    }
    expect(response.status).toBe(200)
    const saved = Object.fromEntries(writes.map((write) => [write.field, write.value]))
    expect(saved).toEqual(sample.settings)
  })

  it("saves the section and answers with the new description", async () => {
    stored.set("notifications.emails", true)
    const response = await update("notificaciones", { emails: true, digest_time: "07:30" })
    expect(response.status).toBe(200)
    expect(response.headers.get("x-ratelimit-limit")).toBe("10")
    expect(response.headers.get("x-ratelimit-remaining")).toBe("9")
    expect(response.headers.get("x-frame-options")).toBe("DENY")
    expect(writes).toEqual([
      { field: "notifications.emails", value: true, actorId: golden.userId, at: NOW },
      { field: "notifications.digest_time", value: "07:30", actorId: golden.userId, at: NOW },
    ])
    expect(response.json.notifications).toEqual({ emails: { value: true, source: "pantalla" }, digest_time: { value: "07:30", source: "pantalla" } })
  })

  it("turns the teacher assistant on and off without a password and without touching the other settings", async () => {
    stored.set("teacher_assistant.trusted_sites", ["scielo.org"])
    const on = await update("asistente-docente", { enabled: true })
    expect(on.status).toBe(200)
    expect(on.json.teacher_assistant).toEqual({ enabled: { value: true, source: "pantalla" }, trusted_sites: { value: ["scielo.org"], source: "pantalla" }, provider: { value: "deepseek", source: "entorno", available: ["deepseek"] }, model: { value: "deepseek-v4-pro", source: "entorno" }, reasoning: { value: "high", source: "entorno" }, instructions: { value: DEFAULT_INSTRUCTIONS, source: "entorno" } })
    expect(writes).toEqual([{ field: "teacher_assistant.enabled", value: true, actorId: golden.userId, at: NOW }])

    writes = []
    const off = await update("asistente-docente", { enabled: "0" })
    expect(off.json.teacher_assistant).toEqual({ enabled: { value: false, source: "pantalla" }, trusted_sites: { value: ["scielo.org"], source: "pantalla" }, provider: { value: "deepseek", source: "entorno", available: ["deepseek"] }, model: { value: "deepseek-v4-pro", source: "entorno" }, reasoning: { value: "high", source: "entorno" }, instructions: { value: DEFAULT_INSTRUCTIONS, source: "entorno" } })
    expect(writes).toEqual([{ field: "teacher_assistant.enabled", value: false, actorId: golden.userId, at: NOW }])
  })

  it("saves the trusted pages with the switch, keeping only the host of each one, without duplicates and in order", async () => {
    const saved = await update("asistente-docente", { enabled: true, trusted_sites: [" https://www.SciELO.org/revistas?q=1 ", "repositorio.ueb.edu.ec", "scielo.org"] })
    expect(saved.status).toBe(200)
    expect(writes).toEqual([
      { field: "teacher_assistant.enabled", value: true, actorId: golden.userId, at: NOW },
      { field: "teacher_assistant.trusted_sites", value: ["scielo.org", "repositorio.ueb.edu.ec"], actorId: golden.userId, at: NOW },
    ])
    expect(saved.json.teacher_assistant).toEqual({ enabled: { value: true, source: "pantalla" }, trusted_sites: { value: ["scielo.org", "repositorio.ueb.edu.ec"], source: "pantalla" }, provider: { value: "deepseek", source: "entorno", available: ["deepseek"] }, model: { value: "deepseek-v4-pro", source: "entorno" }, reasoning: { value: "high", source: "entorno" }, instructions: { value: DEFAULT_INSTRUCTIONS, source: "entorno" } })

    writes = []
    expect((await update("asistente-docente", { enabled: true, trusted_sites: [] })).status).toBe(200)
    expect(writes.at(-1)).toEqual({ field: "teacher_assistant.trusted_sites", value: [], actorId: golden.userId, at: NOW })
  })

  it("saves the AI of the assistant, keeps it when it is not sent and refuses any other name", async () => {
    const saved = await update("asistente-docente", { enabled: true, provider: "gemini" })
    expect(saved.status).toBe(200)
    expect(writes.at(-1)).toEqual({ field: "teacher_assistant.provider", value: "gemini", actorId: golden.userId, at: NOW })
    expect((saved.json.teacher_assistant as { provider: unknown }).provider).toMatchObject({ value: "gemini", source: "pantalla" })

    writes = []
    await update("asistente-docente", { enabled: true })
    expect(writes.map((write) => write.field)).toEqual(["teacher_assistant.enabled"])
    writes = []
    expect((await update("asistente-docente", { enabled: true, provider: "otro" })).status).toBe(422)
    expect(writes).toEqual([])
  })

  it("saves the AI, its model and its reasoning together", async () => {
    const saved = await update("asistente-docente", { enabled: true, provider: "gemini", model: "gemini-4-neon", reasoning: "xhigh" })
    expect(saved.status).toBe(200)
    expect(writes.map((write) => [write.field, write.value])).toEqual([
      ["teacher_assistant.enabled", true],
      ["teacher_assistant.provider", "gemini"],
      ["teacher_assistant.model", "gemini-4-neon"],
      ["teacher_assistant.reasoning", "xhigh"],
    ])
    expect(saved.json.teacher_assistant).toMatchObject({ provider: { value: "gemini" }, model: { value: "gemini-4-neon", source: "pantalla" }, reasoning: { value: "xhigh", source: "pantalla" } })
  })

  it.each([
    ["a model of the other AI", { provider: "gemini", model: "deepseek-flash", reasoning: "low" }, "model"],
    ["a model that is not in the list", { provider: "deepseek", model: "deepseek-chat", reasoning: "high" }, "model"],
    ["a reasoning the model does not take", { provider: "gemini", model: "gemini-4-neon", reasoning: "minimal" }, "reasoning"],
    ["a made-up reasoning", { reasoning: "infinito" }, "reasoning"],
  ])("refuses %s and saves nothing", async (_case, choice, field) => {
    const refused = await update("asistente-docente", { enabled: true, ...choice })
    expect(refused.status).toBe(422)
    expect(Object.keys(refused.json.errors as object)).toEqual([field])
    expect(writes).toEqual([])
  })

  it("saves the instructions of the assistant, keeping only the parts that differ from the original", async () => {
    const saved = await update("asistente-docente", { enabled: true, instructions: { ...DEFAULT_INSTRUCTIONS, formato: "Responda en una línea.", limites: "" } })
    expect(saved.status).toBe(200)
    expect(writes.at(-1)).toEqual({ field: "teacher_assistant.instructions", value: { formato: "Responda en una línea.", limites: "" }, actorId: golden.userId, at: NOW })
    expect((saved.json.teacher_assistant as { instructions: unknown }).instructions).toEqual({ value: { ...DEFAULT_INSTRUCTIONS, formato: "Responda en una línea.", limites: "" }, source: "pantalla" })

    writes = []
    await update("asistente-docente", { enabled: true })
    expect(writes.map((write) => write.field)).toEqual(["teacher_assistant.enabled"])
    writes = []
    const tooLong = await update("asistente-docente", { enabled: true, instructions: { rol: "x".repeat(12001) } })
    expect([tooLong.status, tooLong.json.errors]).toEqual([422, { instructions: ["«Rol y objetivo» admite hasta 12000 caracteres."] }])
    expect(writes).toEqual([])
  })

  it("rejects the trusted pages naming the position of each invalid one, and saves nothing", async () => {
    const rejected = await update("asistente-docente", { enabled: true, trusted_sites: ["scielo.org", "localhost", "192.168.1.10"] })
    expect(rejected.status).toBe(422)
    expect(rejected.json.errors).toEqual({
      trusted_sites: ["La página 2 no es una dirección válida (ejemplo: scielo.org).", "La página 3 no es una dirección válida (ejemplo: scielo.org)."],
    })
    const tooMany = await update("asistente-docente", { enabled: true, trusted_sites: Array.from({ length: 31 }, (_, index) => `sitio${index}.org`) })
    expect(tooMany.json.errors).toEqual({ trusted_sites: ["Puede guardar hasta 30 páginas."] })
    expect(writes).toEqual([])
  })

  it("rejects a teacher assistant switch that is not true or false, and every other role", async () => {
    for (const body of [{}, { enabled: "quizas" }, { enabled: [true] }]) {
      const rejected = await update("asistente-docente", body)
      expect(rejected.status).toBe(422)
      expect(Object.keys(rejected.json.errors as object)).toEqual(["enabled"])
    }
    world.assignments = [makeAssignment({ role: "docente" })]
    expect((await update("asistente-docente", { enabled: true })).status).toBe(403)
    expect(writes).toEqual([])
  })

  it("never saves a section it does not know, such as the removed AI one, even with the right password", async () => {
    const rejected = await update("ia", { current_password: PASSWORD, driver: "disabled", api_key: "sk-nueva", connect_timeout: 2, timeout: 50 })
    expect(rejected.status).toBe(422)
    expect(writes).toEqual([])
  })

  it("saves the library only with the current password", async () => {
    const library = { driver: "koha", base_url: "https://biblioteca.ueb.edu.ec/" }
    expect((await update("biblioteca", library)).status).toBe(422)
    expect((await update("biblioteca", { ...library, current_password: "otra" })).status).toBe(422)
    expect(writes).toEqual([])
    expect((await update("biblioteca", { ...library, current_password: PASSWORD })).status).toBe(200)
    expect(writes.map((write) => [write.field, write.value])).toEqual([["library.driver", "koha"], ["library.base_url", "https://biblioteca.ueb.edu.ec"]])
  })

  it("answers 500 when the current password is a list, like PHP's password_verify", async () => {
    expect((await update("biblioteca", { current_password: ["x"], driver: "koha", base_url: "https://b.ec" })).status).toBe(500)
    expect(writes).toEqual([])
  })

  it("forbids every other role and throttles after ten attempts a minute", async () => {
    world.assignments = [makeAssignment({ role: "coordinador" })]
    const denied = await update("notificaciones", { emails: true, digest_time: "07:30" })
    expect(denied.status).toBe(403)
    expect(denied.text).toBe('{"message":"No tiene permiso para hacer esto."}')
    for (let attempt = 1; attempt < 10; attempt += 1) await update("notificaciones", {})
    const limited = await update("notificaciones", {})
    expect(limited.status).toBe(429)
    expect(limited.headers.get("retry-after")).toBe("60")
  })
})

describe("POST admin/system-settings/biblioteca/test", () => {
  it("counts the Koha libraries", async () => {
    expect((await probe()).json).toEqual({ ok: true, message: "Conexión correcta: 2 bibliotecas" })
    libraries = async () => [{ code: "BC" }]
    expect((await probe()).json).toEqual({ ok: true, message: "Conexión correcta: 1 biblioteca" })
    libraries = async () => Promise.reject(new Error("caído"))
    expect((await probe()).json).toEqual({ ok: false, message: "No se pudo consultar el catálogo de la biblioteca" })
    environment = { ...ENVIRONMENT, CATALOG_DRIVER: "disabled" }
    expect((await probe()).json).toEqual({ ok: false, message: "La búsqueda en la biblioteca está desactivada" })
  })
})
