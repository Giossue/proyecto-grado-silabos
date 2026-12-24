// @vitest-environment node
import { describe, expect, it } from "vitest"
import { chatDetail, chatsListing, spendingListing, type AssistantUsageRepository, type ChatRow, type TimedMessage, type UsageFilters } from "./usageListing"

const CHAT = "c0000000-0000-4000-8000-000000000001"
const CAREER = "a0000000-0000-4000-8000-000000000001"
const row: ChatRow = {
  id: CHAT, teacher: "Rosa Quintanilla", subject: "Redes", code: "SW-701", parallel: "A", career: "Software", faculty: "Ciencias Administrativas", period: "2026-2027",
  questions: 2, usd: 0.0345, startedAt: "2026-12-24T10:00:00+00:00", lastAt: "2026-12-24T10:05:00+00:00", state: "abierto", reason: null, endedAt: null,
}
const links = { path: "http://localhost/api/v1/admin/assistant/chats", query: new Map<string, string>() } as unknown as Parameters<typeof chatsListing>[1]

function repository(overrides: Partial<AssistantUsageRepository> = {}) {
  const asked: { filters: UsageFilters; page?: number; sort?: unknown; group?: string }[] = []
  const usage: AssistantUsageRepository = {
    chats: async (filters, page, _perPage, sort) => (asked.push({ filters, page, sort }), { total: 1, items: [row] }),
    spending: async (group, filters, page, _perPage, sort) => (asked.push({ group, filters, page, sort }), { total: 2, items: [{ id: CAREER, name: "Software", chats: 3, questions: 10, usd: 0.25, average: 0.05 }, { id: null, name: null, chats: 1, questions: 2, usd: null, average: null }] }),
    totals: async () => ({ chats: 4, questions: 10, usd: 0.25 }),
    spendingTotals: async () => ({ chats: 4, questions: 12, usd: 0.31 }),
    options: async (teacherId) => ({ periods: [{ id: "p", code: "2026-2027" }], faculties: [], careers: [], teacher: teacherId === null ? null : { id: teacherId, name: "Rosa Quintanilla" } }),
    chat: async (id) => (id === CHAT ? { ...row, messages: [] } : null),
    ...overrides,
  }
  return { usage, asked }
}

const message = (extra: Partial<TimedMessage>): TimedMessage => ({
  id: "m", syllabusId: "s", userId: "u", role: "asistente", state: "completado", replyTo: null, content: {}, sentFields: [], oldProposals: [], errorCode: null, key: null, createdAt: 1_800_000_000, seconds: 8.4, consumption: [], ...extra,
})

describe("the chats of the assistant that Administration sees", () => {
  it("are listed with their teacher, subject, career, period, questions and cost, with the filters and the order asked for", async () => {
    const { usage, asked } = repository()

    const listed = await chatsListing(usage, links, { q: "  redes ", career: CAREER, sort: "cost", dir: "desc" })

    expect(asked).toEqual([{ filters: { search: "redes", periodId: null, facultyId: null, careerId: CAREER, teacherId: null, state: null }, page: 1, sort: { column: "cost", direction: "desc" } }])
    expect(listed.chats).toMatchObject({ total: 1, per_page: 20, current_page: 1 })
    expect(listed.chats.data).toEqual([
      { id: CHAT, teacher: "Rosa Quintanilla", subject: "Redes", code: "SW-701", parallel: "A", career: "Software", faculty: "Ciencias Administrativas", period: "2026-2027", questions: 2, cost_usd: 0.0345, started_at: row.startedAt, last_at: row.lastAt, state: "abierto", state_reason: null, state_at: null },
    ])
    expect(listed.totals).toEqual({ chats: 4, questions: 10, cost_usd: 0.25 })
    expect(listed.periods).toEqual([{ id: "p", code: "2026-2027" }])
  })

  it("can be those of one teacher, who is named so the screen can say it", async () => {
    const { usage, asked } = repository()

    expect((await chatsListing(usage, links, { teacher: CHAT })).teacher).toEqual({ id: CHAT, name: "Rosa Quintanilla" })
    expect(asked[0]).toMatchObject({ filters: { teacherId: CHAT, search: null } })
    expect((await chatsListing(usage, links, {})).teacher).toBeNull()
  })

  it("stay when their syllabus goes away, saying what happened, why and when", async () => {
    const gone: ChatRow = { ...row, state: "silabo_reiniciado", reason: "Coordinación lo reinició", endedAt: "2026-12-24T11:00:00+00:00" }
    const { usage, asked } = repository({ chat: async () => ({ ...gone, messages: [message({ content: { texto: "Listo." } })] }) })

    await chatsListing(usage, links, { state: "silabo_reiniciado" })
    const detail = (await chatDetail(usage, CHAT, 0))!

    expect(asked[0]).toMatchObject({ filters: { state: "silabo_reiniciado" } })
    expect(detail.chat).toMatchObject({ state: "silabo_reiniciado", state_reason: "Coordinación lo reinició", state_at: "2026-12-24T11:00:00+00:00", cost_usd: 0.0345 })
    expect(detail.messages).toHaveLength(1)
  })

  it("show each answer with what it used and cost: model, time, tokens of the chat and of the documents, and the internet", async () => {
    const { usage } = repository({
      chat: async () => ({
        ...row,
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
    })

    const detail = (await chatDetail(usage, CHAT, 1_800_000_100))!

    expect(detail.chat).toMatchObject({ id: CHAT, teacher: "Rosa Quintanilla", questions: 2, cost_usd: 0.0345 })
    expect(detail.messages[0]).toMatchObject({ role: "usuario", content: "¿Cuánto pesa el examen?", usage: null })
    expect(detail.messages[1]).toMatchObject({
      role: "asistente", content: "El **70 %**.", status: "completado",
      steps: [{ tool: "ver_fichas", ok: true, detail: ["Reglamento"] }, { tool: "leer_documentos", ok: true, detail: [] }],
    })
    expect(detail.messages[1].usage).toEqual({
      model: "Gemini Helium", seconds: 8, cost_usd: 0.0375,
      chat: { input: 12000, cached: 4000, output: 700 }, documents: { times: 1, input: 15000, cached: 0, output: 900 }, internet: { times: 4 },
    })
    expect(detail.messages[2].usage).toMatchObject({ model: "DeepSeek Flash", seconds: 0, cost_usd: 0.000005, documents: null, internet: null })
    expect(detail.messages[3].usage).toBeNull()
  })

  it("answer nothing for a chat that does not exist or an id that is not one", async () => {
    const { usage } = repository()
    expect(await chatDetail(usage, "c0000000-0000-4000-8000-000000000009", 0)).toBeNull()
    expect(await chatDetail(usage, "../otro", 0)).toBeNull()
  })
})

describe("what the assistant costs, as Administration sees it", () => {
  it("is grouped by use unless another group is asked for, with its own totals and the average", async () => {
    const { usage, asked } = repository()

    expect((await spendingListing(usage, links, {})).group).toBe("uso")
    const listed = await spendingListing(usage, links, { group: "carrera" })
    expect(asked.map(({ group }) => group)).toEqual(["uso", "carrera"])
    expect(listed.totals).toEqual({ chats: 4, questions: 12, cost_usd: 0.31 })
    expect(listed.group).toBe("carrera")
    expect(listed.spending.data).toEqual([
      { id: CAREER, name: "Software", chats: 3, questions: 10, average_usd: 0.05, cost_usd: 0.25 },
      { id: null, name: "Institucional", chats: 1, questions: 2, average_usd: null, cost_usd: null },
    ])
  })

  it("names each use, and what has no career, period, person or model", async () => {
    const named = async (group: string, names: (string | null)[]) => {
      const { usage } = repository({ spending: async () => ({ total: names.length, items: names.map((name) => ({ id: name, name, chats: 1, questions: 1, usd: 0, average: 0 })) }) })
      return (await spendingListing(usage, links, { group })).spending.data.map(({ name }) => name)
    }
    expect(await named("uso", ["chat", "lectura", "busqueda", "documento", "correo"])).toEqual(["Chat", "PDF que abre el chat", "Búsquedas en internet", "Lectura de documentos al subirlos", "correo"])
    expect(await Promise.all(["periodo", "facultad", "carrera", "docente", "modelo"].map((group) => named(group, [null])))).toEqual([["Sin período"], ["Institucional"], ["Institucional"], ["Cuenta eliminada"], ["Sin modelo (internet)"]])
  })

  it("names the models as Administration chooses them", async () => {
    const { usage } = repository({ spending: async () => ({ total: 3, items: ["gemini:gemini-helium", "teacher-simulator-v1", "deepseek:retirado"].map((name) => ({ id: name, name, chats: 1, questions: 1, usd: 0, average: 0 })) }) })

    const listed = await spendingListing(usage, links, { group: "modelo" })

    expect(listed.spending.data.map(({ name }) => name)).toEqual(["Gemini Helium", "Simulador", "retirado"])
  })
})
