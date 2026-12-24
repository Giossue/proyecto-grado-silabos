// @vitest-environment node
import { describe, expect, it } from "vitest"
import { careerSummary, careerUsage, teacherConversation, teacherUsage, usageByCareer, type AssistantUsageRepository, type ConversationChat, type ThreadRow, type TimedMessage } from "./usageByCareer"

const CAREER = "a0000000-0000-4000-8000-000000000001"
const TEACHER = "b0000000-0000-4000-8000-000000000001"
const PARALLEL = "d0000000-0000-4000-8000-000000000001"
const PERIOD = "e0000000-0000-4000-8000-000000000001"
const TODAY = "2026-12-24"

const software = { id: CAREER, code: "SW", name: "Software", faculty: "Ciencias Administrativas" }
const rosa = { id: TEACHER, name: "Rosa Quintanilla" }
const thread: ThreadRow = {
  teacherId: TEACHER, teacher: rosa.name, parallelId: PARALLEL, periodId: PERIOD, period: "2026-2027", subject: "Redes", parallel: "A", career: "Software", careerCode: "SW",
  questions: 2, usd: 0.0345, lastAt: "2026-12-24T10:05:00+00:00",
}
const threadShown = {
  teacher_id: TEACHER, teacher: rosa.name, parallel_id: PARALLEL, period_id: PERIOD, period: "2026-2027", subject: "Redes", parallel: "A", career: "Software", career_code: "SW",
  questions: 2, cost_usd: 0.0345, last_at: "2026-12-24T10:05:00+00:00",
}

function repository(overrides: Partial<AssistantUsageRepository> = {}) {
  const asked: unknown[] = []
  const usage: AssistantUsageRepository = {
    periods: async () => [{ id: PERIOD, code: "2026-2027" }],
    careers: async (periodId) => (asked.push(periodId), [{ ...software, teachers: 1, questions: 2, documents: 1, usd: 0.05, lastAt: "2026-12-24T10:05:00+00:00" }, { teachers: 0, questions: 0, documents: 2, usd: 0.02, lastAt: "2026-12-22T10:00:00+00:00" }]),
    career: async (code) => (code.toLowerCase() === "sw" ? software : null),
    threads: async (of) => (asked.push(of), [thread]),
    documents: async (careerId) => (asked.push({ documentsOf: careerId }), [{ id: "x", name: null, person: null, period: null, usd: 0.02, readAt: "2026-12-22T10:00:00+00:00" }]),
    teacher: async (id) => (id === TEACHER ? rosa : null),
    conversation: async () => [],
    spending: async (group, scope, page, perPage) => (asked.push({ group, scope, page, perPage }), { total: 2, items: group === "docente" ? [{ id: TEACHER, code: null, name: rosa.name, chats: 1, questions: 2, usd: 0.03, average: 0.015 }, { id: null, code: null, name: null, chats: 0, questions: 1, usd: null, average: null }] : [] }),
    spendingTotals: async (scope) => (asked.push({ totalsOf: scope }), { chats: 1, questions: 2, teachers: 1, usd: 0.05, asked: 0.03 }),
    spendingSeries: async () => [],
    firstSpending: async (scope) => (asked.push({ firstOf: scope }), "2026-12-20"),
    ...overrides,
  }
  return { usage, asked }
}

const message = (extra: Partial<TimedMessage>): TimedMessage => ({
  id: "m", syllabusId: "s", userId: "u", role: "asistente", state: "completado", replyTo: null, content: {}, sentFields: [], oldProposals: [], errorCode: null, key: null, createdAt: 1_800_000_000, seconds: 8.4, consumption: [], ...extra,
})
const chat = (extra: Partial<ConversationChat>): ConversationChat => ({ id: "c1", startedAt: "2026-12-24T10:00:00+00:00", state: "abierto", reason: null, endedAt: null, messages: [], ...extra })

describe("the use of the assistant, career by career", () => {
  it("says for each career how many teachers, questions and documents, what it cost and when it was last used, and leaves the institutional documents in a row without career", async () => {
    const { usage, asked } = repository()

    expect(await usageByCareer(usage, { period: PERIOD })).toEqual({
      periods: [{ id: PERIOD, code: "2026-2027" }],
      careers: [
        { ...software, teachers: 1, questions: 2, documents: 1, cost_usd: 0.05, last_at: "2026-12-24T10:05:00+00:00" },
        { id: null, code: null, name: null, faculty: null, teachers: 0, questions: 0, documents: 2, cost_usd: 0.02, last_at: "2026-12-22T10:00:00+00:00" },
      ],
    })
    await usageByCareer(usage, { period: "2026" })
    expect(asked).toEqual([PERIOD, null])
  })

  it("breaks a career down into what each teacher asked in each subject and the documents that were read", async () => {
    const { usage, asked } = repository()

    expect(await careerUsage(usage, "SW")).toEqual({ career: software, threads: [threadShown], documents: [{ id: "x", name: null, person: null, period: null, cost_usd: 0.02, read_at: "2026-12-22T10:00:00+00:00" }] })
    expect(asked).toEqual([{ careerId: CAREER }, { documentsOf: CAREER }])
  })

  it("opens the institutional documents as one more career, without teachers, and nothing for a career that does not exist", async () => {
    const { usage, asked } = repository()

    expect(await careerUsage(usage, "Institucional")).toMatchObject({ career: null, threads: [], documents: [{ id: "x" }] })
    expect(asked).toEqual([{ documentsOf: null }])
    expect([await careerUsage(usage, "otra"), await careerSummary(usage, "otra", {}, TODAY)]).toEqual([null, null])
  })

  it("sums up a career with its own figures and the people who spent the most", async () => {
    const { usage, asked } = repository()

    const shown = (await careerSummary(usage, "sw", { range: "7" }, TODAY))!

    expect(shown).toMatchObject({ career: software, summary: { range: "7", from: "2026-12-18", totals: { teachers: 1, cost_usd: 0.05 } } })
    expect(shown.people).toEqual([{ id: TEACHER, name: rosa.name, chats: 1, cost_usd: 0.03 }, { id: null, name: "Cuenta eliminada", chats: 0, cost_usd: 0 }])
    expect(asked).toContainEqual({ group: "docente", scope: { days: { from: "2026-12-18", to: TODAY }, careerId: CAREER }, page: 1, perPage: 5 })
    expect(asked).toContainEqual({ totalsOf: { days: { from: "2026-12-11", to: "2026-12-17" }, careerId: CAREER } })
  })

  it("starts the whole history on the first day that career spent something, not on the first of all", async () => {
    const { usage, asked } = repository()

    expect(await careerSummary(usage, "institucional", { range: "todo" }, TODAY)).toMatchObject({ career: null, summary: { from: "2026-12-20", previous_usd: null } })
    expect(asked[0]).toEqual({ firstOf: { days: null, careerId: null } })
  })
})

describe("what one teacher asked", () => {
  it("is listed by subject, whatever the career", async () => {
    const { usage, asked } = repository()

    expect(await teacherUsage(usage, TEACHER)).toEqual({ teacher: rosa, threads: [threadShown] })
    expect(asked).toEqual([{ teacherId: TEACHER }])
    expect([await teacherUsage(usage, CAREER), await teacherUsage(usage, "../otro")]).toEqual([null, null])
  })

  it("joins the chats of a subject, each saying what happened to its syllabus", async () => {
    const { usage } = repository({
      conversation: async () => [
        chat({ state: "silabo_reiniciado", reason: "Coordinación lo reinició", endedAt: "2026-12-24T11:00:00+00:00", messages: [message({ content: { texto: "Listo." } })] }),
        chat({ id: "c2", startedAt: "2026-12-24T12:00:00+00:00" }),
      ],
    })

    const { chats } = (await teacherConversation(usage, TEACHER, PARALLEL, PERIOD, 0))!

    expect(chats[0]).toMatchObject({ id: "c1", started_at: "2026-12-24T10:00:00+00:00", state: "silabo_reiniciado", state_reason: "Coordinación lo reinició", state_at: "2026-12-24T11:00:00+00:00", messages: [{ content: "Listo." }] })
    expect(chats[1]).toEqual({ id: "c2", started_at: "2026-12-24T12:00:00+00:00", state: "abierto", state_reason: null, state_at: null, messages: [] })
  })

  it("shows each answer with what it used and cost: model, time, tokens of the chat and of the documents, and the internet", async () => {
    const { usage } = repository({
      conversation: async () => [
        chat({
          messages: [
            message({ id: "q", role: "usuario", content: { texto: "¿Cuánto pesa el examen?" }, seconds: null }),
            message({
              id: "a",
              content: {
                texto: "El **70 %**.", pasos: 3,
                traza: [{ paso: 1, funcion: "ver_fichas", resultado: "ok", detalle: ["Reglamento"] }, { paso: 2, funcion: "leer_documentos", resultado: "ok" }, { paso: 3, funcion: "responder", resultado: "ok" }],
              },
              consumption: [
                { use: "lectura", model: "gemini-helium", times: 1, input: 15000, cached: 0, output: 900, usd: 0.0216 },
                { use: "chat", model: "gemini-helium", times: 1, input: 12000, cached: 4000, output: 700, usd: 0.0129 },
                { use: "busqueda", model: null, times: 4, input: 0, cached: 0, output: 0, usd: 0.003 },
              ],
            }),
            message({ id: "plain", content: { texto: "Corta." }, consumption: [{ use: "chat", model: "deepseek-flash", times: 1, input: 10, cached: 0, output: 5, usd: 0.000005 }], seconds: -0.6 }),
            message({ id: "old", content: { texto: "De antes." } }),
          ],
        }),
      ],
    })

    const { messages } = (await teacherConversation(usage, TEACHER, PARALLEL, PERIOD, 1_800_000_100))!.chats[0]!

    expect(messages[0]).toMatchObject({ role: "usuario", content: "¿Cuánto pesa el examen?", usage: null })
    expect(messages[1]).toMatchObject({
      role: "asistente", content: "El **70 %**.", status: "completado",
      steps: [{ tool: "ver_fichas", ok: true, detail: ["Reglamento"] }, { tool: "leer_documentos", ok: true, detail: [] }],
    })
    expect(messages[1]!.usage).toEqual({
      model: "Gemini Helium", seconds: 8, cost_usd: 0.0375,
      chat: { input: 12000, cached: 4000, output: 700 }, documents: { times: 1, input: 15000, cached: 0, output: 900 }, internet: { times: 4 },
    })
    expect(messages[2]!.usage).toMatchObject({ model: "DeepSeek Flash", seconds: 0, cost_usd: 0.000005, documents: null, internet: null })
    expect(messages[3]!.usage).toBeNull()
  })

  it("is nothing when there are no chats there or an id is not one", async () => {
    const { usage } = repository({ conversation: async (_teacher, parallel) => (parallel === PARALLEL ? [] : [chat({})]) })

    expect(await teacherConversation(usage, TEACHER, PARALLEL, PERIOD, 0)).toBeNull()
    expect(await teacherConversation(usage, TEACHER, "../otro", PERIOD, 0)).toBeNull()
  })
})
