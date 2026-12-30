// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import type { PhpRecord } from "../configuration/phpValues"
import { aiConfig, type AiConfig } from "./config"
import { answerTeacherAssistant } from "./teacherAnswerJob"
import { sendTeacherAssistantMessage, showTeacherAssistant, startNewTeacherAssistantChat, type TeacherAssistantRouteDeps } from "./teacherAssistantRoutes"
import { CAREER_ID, fakeTeacherStore, OTHER_SYLLABUS_ID, storeWorld, SYLLABUS_ID, type StoreWorld } from "./teacherStoreTesting"
import type { TeacherAssistantStore } from "./teacherAssistantStore"
import { docOf, line, teacherWrites } from "./teacherTesting"
import { call, resetCallSequence, scriptedGateway, testConfig } from "./testing"

const TEACHER = golden.userId
const OTHER_TEACHER = "d0000000-0000-4000-8000-000000000002"
const MISSING = "50000000-0000-4000-8000-000000000099"
const FORBIDDEN = { message: "No tiene permiso para hacer esto." }
const OFF = "No estoy disponible por ahora."
const BUSY = "Espera a que termine la respuesta anterior."
const KEY = (index: number) => `90000000-0000-4000-8000-${String(index).padStart(12, "0")}`

let world: StoreWorld
let sessions: FakeWorld
let store: TeacherAssistantStore
let config: AiConfig
let enabled: boolean
let clock: number
let today: string
let dispatched: string[]
let dispatchFails: boolean
let sequence: number

beforeEach(() => {
  world = storeWorld(TEACHER, ["descripcion", "objetivo_general"])
  sessions = {
    sessions: new Map([[golden.sessionId, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW }]]),
    users: [makeUser()],
    assignments: [makeAssignment({ role: "docente", careerId: CAREER_ID })],
  }
  store = fakeTeacherStore(world)
  config = testConfig()
  enabled = true
  clock = Date.parse("2026-11-27T15:00:00Z") / 1000
  world.clock = clock
  today = "2026-11-27"
  dispatched = []
  dispatchFails = false
  sequence = 0
  resetCallSequence()
})

const nextId = (prefix: string) => `${prefix}-0000-4000-8000-${String(++sequence).padStart(12, "0")}`

function deps(): TeacherAssistantRouteDeps {
  return {
    bridge: fakeDeps(sessions),
    store,
    config: () => config,
    enabled: async () => enabled,
    today: () => today,
    now: () => clock,
    newQuestionId: () => nextId("a0000000"),
    newAnswerId: () => nextId("b0000000"),
    dispatchAnswer: async (id) => {
      if (dispatchFails) throw new Error("sin cola")
      dispatched.push(id)
    },
  }
}

type Options = { body?: unknown; syllabus?: string; signedIn?: boolean }

function request(method: string, path: string, { body, syllabus = SYLLABUS_ID, signedIn = true }: Options = {}): Request {
  const base = apiRequest(`/api/v1/teacher/syllabi/${syllabus}/assistant${path}`, {
    method,
    cookie: signedIn ? `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}` : undefined,
    headers: { "x-csrf-token": golden.csrfToken, ...(body === undefined ? {} : { "content-type": "application/json" }) },
  })
  return body === undefined ? base : new Request(base, { body: JSON.stringify(body) })
}

async function reply(response: Response) {
  return { status: response.status, headers: response.headers, json: (await response.json()) as PhpRecord }
}

const show = async (options: Options = {}) => reply(await showTeacherAssistant(request("GET", "", options), options.syllabus ?? SYLLABUS_ID, deps()))
const newChat = async (options: Options = {}) => reply(await startNewTeacherAssistantChat(request("DELETE", "", options), options.syllabus ?? SYLLABUS_ID, deps()))
const send = async (message: unknown = "Mejore la descripción", key: unknown = KEY(1), options: Options = {}) =>
  reply(await sendTeacherAssistantMessage(request("POST", "/messages", { ...options, body: { message, idempotency_key: key } }), options.syllabus ?? SYLLABUS_ID, deps()))

async function answered(mensaje = "Le propongo esto.", keys: string[] = ["descripcion", "objetivo_general"], idempotency = KEY(1)) {
  const sent = await send("Mejore", idempotency)
  expect(sent.status).toBe(202)
  const gateway = scriptedGateway([call("leer_campos", { claves: keys }), call("responder_docente", { mensaje })])
  await answerTeacherAssistant(String(sent.json.assistant_message_id), {
    ...deps(),
    gateway: () => gateway,
    appKey: () => "clave",
    teacherSession: async () => ({ user: makeUser(), activeRole: sessions.assignments[0], eligibleRoles: sessions.assignments, session: { id: "", token: "", userId: TEACHER, activeRoleAssignmentId: null, cookies: [] } }),
  })
}

const messagesOf = (response: { json: PhpRecord }) => response.json.messages as PhpRecord[]

describe("availability and conversation", () => {
  it("says it is available, without a daily limit", async () => {
    const response = await show()

    expect(response.status).toBe(200)
    expect(response.json).toEqual({ available: true, busy: false, messages: [] })
  })

  it.each([
    ["the switch is off", () => void (enabled = false)],
    ["the AI has no key", () => void (config = aiConfig({}))],
  ])("says only that it is not available when %s, even with a conversation", async (_case, change) => {
    await answered()
    change()

    expect(await show()).toMatchObject({ status: 200, json: { available: false } })
    expect(Object.keys((await show()).json)).toEqual(["available"])
  })

  it("returns the messages, each answer as the markdown text the model wrote", async () => {
    await answered("Le sugiero:\n\n**Descripción**\n\n- Redes\n- Protocolos")

    const response = await show()

    expect(response.json).toMatchObject({ available: true, busy: false })
    expect(messagesOf(response)).toEqual([
      { id: expect.any(String), role: "usuario", status: "completado", content: "Mejore", error: null, created_at: "2026-11-27T15:00:00+00:00", sources: [], steps: [] },
      { id: expect.any(String), role: "asistente", status: "completado", content: "Le sugiero:\n\n**Descripción**\n\n- Redes\n- Protocolos", error: null, created_at: "2026-11-27T15:00:00+00:00", sources: [], steps: [{ tool: "leer_campos", ok: true, detail: ["Descripción", "Objetivo general"] }] },
    ])
    expect(JSON.stringify(response.json)).not.toContain("traza")
    expect(world.messages.at(-1)!.content).not.toHaveProperty("propuestas")
  })

  it("while an answer is being prepared, returns each thing it already looked at, once and in order", async () => {
    const sent = await send("Mejore")
    const open = world.messages.find((message) => message.id === sent.json.assistant_message_id)!
    open.state = "en_ejecucion"
    const step = (funcion: string, resultado = "ok", detalle?: unknown) => ({ paso: 1, funcion, resultado, ...(detalle === undefined ? {} : { detalle }) })
    open.content = {
      texto: "",
      progreso: [
        step("leer_campos", "ok", ["Descripción", 7]),
        step("leer_malla"),
        step("leer_documentos", "error", ["Reglamento"]),
        step("leer_campos", "error"),
        step("leer_campos", "ok", ["Descripción", "Unidades"]),
        step("leer_documentos", "ok", ["Perfil"]),
        step("buscar_en_sitios_confiables", "error", ["redes"]),
        step("herramienta_desconocida"),
        step("(respuesta inválida)", "error"),
        "leer_sitio_web",
        3,
      ],
    }

    const [, shown] = messagesOf(await show())

    expect(shown).toMatchObject({ status: "en_ejecucion" })
    expect(shown.steps).toEqual([
      { tool: "leer_campos", ok: true, detail: ["Descripción", "Unidades"] },
      { tool: "leer_malla", ok: true, detail: [] },
      { tool: "leer_documentos", ok: true, detail: ["Perfil"] },
      { tool: "buscar_en_sitios_confiables", ok: false, detail: ["redes"] },
    ])
  })

  it("keeps the steps with the finished answer, also in one from before they had detail, and drops them when it was abandoned", async () => {
    await answered()
    const stored = world.messages.at(-1)!
    stored.content.traza = [{ paso: 1, funcion: "ver_fichas", resultado: "ok" }, { paso: 2, funcion: "responder_docente", resultado: "ok" }]
    expect(messagesOf(await show())[1].steps).toEqual([{ tool: "ver_fichas", ok: true, detail: [] }])

    delete stored.content.traza
    expect(messagesOf(await show())[1].steps).toEqual([])

    stored.state = "en_ejecucion"
    stored.content = { texto: "", progreso: [{ paso: 1, funcion: "ver_fichas", resultado: "ok" }] }
    stored.createdAt -= 100_000
    expect(messagesOf(await show())[1]).toMatchObject({ status: "fallido", steps: [] })
  })

  it("returns the pages of each answer with their number, site, title, address and summary", async () => {
    await answered("- Modelo OSI [1]\n- Tramas [2]")
    world.messages.at(-1)!.content.fuentes = [
      { n: 1, titulo: "Redes", url: "https://scielo.org/redes", sitio: "scielo.org", resumen: "Capa física." },
      { n: 2, titulo: "Enlace", url: "https://www.redalyc.org/enlace", sitio: "redalyc.org", resumen: "Tramas." },
    ]

    const [question, shown] = messagesOf(await show())

    expect(shown.content).toBe("- Modelo OSI [1]\n- Tramas [2]")
    expect(shown.sources).toEqual([
      { n: 1, title: "Redes", url: "https://scielo.org/redes", site: "scielo.org", summary: "Capa física." },
      { n: 2, title: "Enlace", url: "https://www.redalyc.org/enlace", site: "redalyc.org", summary: "Tramas." },
    ])
    expect(question.sources).toEqual([])
    expect(JSON.stringify((await show()).json)).not.toContain("fuentes")
  })

  it("shows the proposals an earlier version stored as text after the message of their answer", async () => {
    await answered("Le propongo esto.")
    const stored = world.messages.at(-1)!
    stored.oldProposals = [
      { label: "Descripción", text: "Estudia redes." },
      { label: "Objetivo 2 de Objetivos específicos", text: "Comparar protocolos" },
    ]

    const [, shown] = messagesOf(await show())

    expect(shown.content).toBe("Le propongo esto.\n\n**Descripción**\n\nEstudia redes.\n\n**Objetivo 2 de Objetivos específicos**\n\nComparar protocolos")
    expect(shown).not.toHaveProperty("proposals")
  })

  it("does not read the syllabus to show the conversation, so later changes leave the answers as they were", async () => {
    await answered()
    const before = messagesOf(await show())
    teacherWrites(world, "descripcion", docOf(line("Escrito después.")))
    world.allowed.delete("objetivo_general")
    store.reading.values = async () => {
      throw new Error("no debía leer el sílabo")
    }

    expect(messagesOf(await show())).toEqual(before)
  })
})

describe("authorization of every route", () => {
  const routes = (options: Options) => [() => show(options), () => send("Pedido", KEY(50), options), () => newChat(options)]

  async function expectEverywhere(status: number, json: PhpRecord | null, options: Options = {}) {
    const before = structuredClone(world.messages)
    const queued = dispatched.length
    for (const route of routes(options)) {
      const response = await route()
      expect(response.status).toBe(status)
      if (json !== null) expect(response.json).toEqual(json)
    }
    expect(world.messages).toEqual(before)
    expect(dispatched).toHaveLength(queued)
  }

  beforeEach(async () => {
    await answered()
  })

  it("asks for a session", async () => {
    await expectEverywhere(401, { message: "Unauthenticated." }, { signedIn: false })
  })

  it("answers 404 for a syllabus that does not exist", async () => {
    await expectEverywhere(404, null, { syllabus: MISSING })
  })

  it.each([
    ["the syllabus belongs to another teacher", () => void world.teachers.set(SYLLABUS_ID, [OTHER_TEACHER])],
    ["it was sent to review", () => void (world.facts.state = "en_revision")],
    ["it is approved", () => void (world.facts.state = "aprobado")],
    ["the period is paused", () => void (world.facts.processState = "pausado")],
    ["the deadline passed", () => void (world.facts.dueOn = "2026-11-26")],
    ["it belongs to another career", () => void (world.facts.careerId = "c0000000-0000-4000-8000-000000000009")],
    ["the active role is not the teacher", () => void (sessions.assignments[0] = { ...sessions.assignments[0], role: "coordinador" })],
  ])("refuses with 403 when %s", async (_case, change) => {
    change()

    await expectEverywhere(403, FORBIDDEN)
  })

  it.each([
    ["the switch is off", () => void (enabled = false)],
    ["the AI has no key", () => void (config = aiConfig({}))],
  ])("refuses to send or start a new chat when %s", async (_case, change) => {
    change()
    const before = structuredClone(world.messages)

    expect(await send("Pedido", KEY(51))).toMatchObject({ status: 422, json: { message: OFF, errors: { assistant: [OFF] } } })
    expect(await newChat()).toMatchObject({ status: 422, json: { message: OFF, errors: { assistant: [OFF] } } })
    expect(world.messages).toEqual(before)
    expect(dispatched).toHaveLength(1)
    enabled = true
    config = testConfig()
    expect(messagesOf(await show())).toHaveLength(2)
  })

  it("hides the conversation of the earlier teacher after a reassignment", async () => {
    world.teachers.set(SYLLABUS_ID, [OTHER_TEACHER])
    sessions.users = [makeUser({ id: OTHER_TEACHER })]
    sessions.assignments = [makeAssignment({ userId: OTHER_TEACHER, role: "docente", careerId: CAREER_ID })]
    sessions.sessions.set(golden.sessionId, { payload: sessionPayload(loggedInAttributes({ user_id: OTHER_TEACHER })), lastActivity: NOW })

    expect((await show()).json).toEqual({ available: true, busy: false, messages: [] })
  })
})

describe("sending a request", () => {
  it("stores the question and an open answer, and queues the answer once", async () => {
    const response = await send("  Mejore la descripción  ")

    const answer = String(response.json.assistant_message_id)
    expect(response.status).toBe(202)
    expect(response.json).toEqual({ message: "El pedido quedó registrado.", assistant_message_id: answer })
    expect([response.headers.get("x-ratelimit-limit"), response.headers.get("x-ratelimit-remaining")]).toEqual([null, null])
    expect(world.messages).toMatchObject([
      { syllabusId: SYLLABUS_ID, userId: TEACHER, role: "usuario", state: "completado", replyTo: null, key: KEY(1), content: { texto: "Mejore la descripción" } },
      { id: answer, syllabusId: SYLLABUS_ID, userId: TEACHER, role: "asistente", state: "pendiente", replyTo: world.messages[0].id, key: null, content: { texto: "" } },
    ])
    expect(dispatched).toEqual([answer])
    expect((await show()).json).toMatchObject({ busy: true })
  })

  it("validates the text and the request identifier", async () => {
    expect(await send("   ", "x")).toMatchObject({
      status: 422,
      json: { errors: { message: ["El campo pedido es obligatorio."], idempotency_key: ["El campo clave del pedido debe ser un UUID válido."] } },
    })
    expect((await send("x".repeat(4001))).json.errors).toEqual({ message: ["El campo pedido no debe tener más de 4000 caracteres."] })
    expect(world.messages).toEqual([])
  })

  it("answers the same request again without a second question or job", async () => {
    const first = await send()
    const again = await send()

    expect(again.json).toEqual(first.json)
    expect(again.status).toBe(202)
    expect(world.messages).toHaveLength(2)
    expect(dispatched).toHaveLength(1)
  })

  it("allows one open request per teacher and syllabus", async () => {
    await send()

    expect(await send("Otro", KEY(2))).toMatchObject({ status: 422, json: { errors: { busy: [BUSY] } } })
    expect((await send("En otro sílabo", KEY(3), { syllabus: OTHER_SYLLABUS_ID })).status).toBe(202)
  })

  it("keeps one open request when two arrive at once", async () => {
    const outcomes = await Promise.all([send("Uno", KEY(1)), send("Dos", KEY(2))])

    expect(outcomes.map((outcome) => outcome.status).toSorted()).toEqual([202, 422])
    expect(world.messages).toHaveLength(2)
    expect(dispatched).toHaveLength(1)
  })

  it("registers a double click with one identifier only once", async () => {
    const outcomes = await Promise.all([send(), send()])

    expect(outcomes.map((outcome) => outcome.status)).toEqual([202, 202])
    expect(outcomes[0].json).toEqual(outcomes[1].json)
    expect(world.messages).toHaveLength(2)
    expect(dispatched).toHaveLength(1)
  })

  it("gives up an answer that stayed open for more than fifteen minutes", async () => {
    const first = String((await send()).json.assistant_message_id)
    clock += 899
    expect((await send("Otro", KEY(2))).status).toBe(422)
    clock += 2
    world.clock = clock
    expect(messagesOf(await show())[1]).toMatchObject({ status: "fallido", error: OFF.replace(".", ". Puedes seguir editando tu sílabo.") })

    expect((await send("Otro", KEY(2))).status).toBe(202)
    expect(world.messages.find((message) => message.id === first)).toMatchObject({ state: "fallido", errorCode: "asistente_fallido" })
    expect((await show()).json.busy).toBe(true)
  })

  it("closes the answer when the queue does not take it, so the teacher can ask again", async () => {
    dispatchFails = true

    expect(await send()).toMatchObject({ status: 503, json: { message: "No estoy disponible por ahora. Puedes seguir editando tu sílabo." } })
    expect(world.messages[1]).toMatchObject({ state: "fallido", errorCode: "asistente_fallido" })

    dispatchFails = false
    expect((await send("Otro", KEY(2))).status).toBe(202)
  })
})

describe("no daily limit", () => {
  const syllabus = (index: number) => `51000000-0000-4000-8000-${String(index).padStart(12, "0")}`
  const ask = (index: number) => {
    world.teachers.set(syllabus(index), [TEACHER])
    return send(`Pedido ${index}`, KEY(100 + index), { syllabus: syllabus(index) })
  }

  it("accepts the twenty first request of the day and more", async () => {
    for (let index = 0; index < 25; index++) expect((await ask(index)).status).toBe(202)

    expect(world.messages).toHaveLength(50)
    expect(dispatched).toHaveLength(25)
  })

  it("accepts twenty five requests that arrive at once", async () => {
    const outcomes = await Promise.all(Array.from({ length: 25 }, (_, index) => ask(index)))

    expect(outcomes.map((outcome) => outcome.status)).toEqual(Array.from({ length: 25 }, () => 202))
    expect(dispatched).toHaveLength(25)
  })
})

describe("starting a new chat", () => {
  it("closes the conversation, so the panel shows it empty and the next request starts another one", async () => {
    await answered()
    const before = structuredClone(world.messages)

    expect(await newChat()).toEqual(expect.objectContaining({ status: 200, json: { message: "Nuevo chat iniciado." } }))
    expect((await show()).json).toEqual({ available: true, busy: false, messages: [] })
    expect(world.messages).toEqual(before)

    const sent = await send("Empiezo de nuevo", KEY(2))
    expect(sent.status).toBe(202)
    expect(messagesOf(await show()).map((item) => [item.role, item.content])).toEqual([
      ["usuario", "Empiezo de nuevo"],
      ["asistente", ""],
    ])
  })

  it("does not hand the model the turns of the closed chat", async () => {
    await answered()
    await newChat()
    await send("Empiezo de nuevo", KEY(2))
    const question = world.messages.find((message) => message.content.texto === "Empiezo de nuevo")!

    expect(await store.earlierTurns(question, 6)).toEqual([])
  })

  it("keeps answering a repeated request of the closed chat with its earlier answer", async () => {
    const first = await send()
    await answerTeacherAssistant(String(first.json.assistant_message_id), {
      ...deps(),
      gateway: () => scriptedGateway([call("responder_docente", { mensaje: "Listo." })]),
      appKey: () => "clave",
      teacherSession: async () => ({ user: makeUser(), activeRole: sessions.assignments[0], eligibleRoles: sessions.assignments, session: { id: "", token: "", userId: TEACHER, activeRoleAssignmentId: null, cookies: [] } }),
    })
    await newChat()

    expect((await send()).json).toEqual(first.json)
    expect(dispatched).toHaveLength(1)
  })

  it("waits while an answer is being prepared", async () => {
    await send()
    const before = structuredClone(world.messages)

    expect(await newChat()).toMatchObject({ status: 422, json: { errors: { chat: [BUSY] } } })
    expect(world.messages).toEqual(before)
    expect((await show()).json).toMatchObject({ busy: true })
    expect(messagesOf(await show())).toHaveLength(2)
  })

  it("gives up an answer that stayed open for more than fifteen minutes and starts the new chat", async () => {
    const first = String((await send()).json.assistant_message_id)
    clock += 901

    expect((await newChat()).status).toBe(200)
    expect(world.messages.find((message) => message.id === first)).toMatchObject({ state: "fallido", errorCode: "asistente_fallido" })
    expect((await show()).json).toEqual({ available: true, busy: false, messages: [] })
  })

  it("only closes the chat of that teacher in that syllabus", async () => {
    await answered()
    await send("En otro sílabo", KEY(3), { syllabus: OTHER_SYLLABUS_ID })

    await newChat()

    expect(messagesOf(await show({ syllabus: OTHER_SYLLABUS_ID }))).toHaveLength(2)
  })
})
