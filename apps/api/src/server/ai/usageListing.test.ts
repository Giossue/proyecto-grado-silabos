// @vitest-environment node
import { describe, expect, it } from "vitest"
import { spendingListing, spendingSummary, type SpendingRepository, type SpendingScope } from "./usageListing"

const CAREER = "a0000000-0000-4000-8000-000000000001"
const links = { path: "http://localhost/api/v1/admin/assistant/spending", query: new Map<string, string>() } as unknown as Parameters<typeof spendingListing>[1]

function repository(overrides: Partial<SpendingRepository> = {}) {
  const asked: { group: string; page: number; sort: unknown }[] = []
  const scopes: SpendingScope[] = []
  const usage: SpendingRepository = {
    spending: async (group, scope, page, _perPage, sort) => (scopes.push(scope), asked.push({ group, page, sort }), { total: 2, items: [{ id: CAREER, code: "SW", name: "Software", chats: 3, questions: 10, usd: 0.25, average: 0.05 }, { id: null, code: null, name: null, chats: 1, questions: 2, usd: null, average: null }] }),
    spendingTotals: async (scope) => (scopes.push(scope), { chats: 4, questions: 12, teachers: 3, usd: 0.31, asked: 0.24 }),
    spendingSeries: async () => [],
    firstSpending: async () => null,
    ...overrides,
  }
  return { usage, asked, scopes }
}

const TODAY = "2026-12-24"

describe("what the assistant costs, as Administration sees it", () => {
  it("is grouped by career over the last 30 days unless something else is asked for", async () => {
    const { usage, asked, scopes } = repository()

    const listed = await spendingListing(usage, links, {}, TODAY)
    expect(listed.group).toBe("carrera")
    expect(listed.spending.data).toEqual([
      { id: CAREER, code: "SW", name: "Software", chats: 3, questions: 10, average_usd: 0.05, cost_usd: 0.25 },
      { id: null, code: null, name: "Institucional", chats: 1, questions: 2, average_usd: null, cost_usd: null },
    ])
    await spendingListing(usage, links, { group: "docente", range: "7", sort: "cost", dir: "asc" }, TODAY)
    await spendingListing(usage, links, { range: "todo" }, TODAY)
    expect(scopes).toEqual([{ days: { from: "2026-11-25", to: TODAY } }, { days: { from: "2026-12-18", to: TODAY } }, { days: null }])
    expect(asked[1]).toEqual({ group: "docente", page: 1, sort: { column: "cost", direction: "asc" } })
  })

  it("names what has no career, period, person or model, and the models as Administration chooses them", async () => {
    const named = async (group: string, names: (string | null)[]) => {
      const { usage } = repository({ spending: async () => ({ total: names.length, items: names.map((name) => ({ id: name, code: null, name, chats: 1, questions: 1, usd: 0, average: 0 })) }) })
      return (await spendingListing(usage, links, { group }, TODAY)).spending.data.map(({ name }) => name)
    }
    expect(await Promise.all(["periodo", "facultad", "carrera", "docente", "modelo"].map((group) => named(group, [null])))).toEqual([["Sin período"], ["Institucional"], ["Institucional"], ["Cuenta eliminada"], ["Sin modelo (internet)"]])
    expect(await named("modelo", ["gemini:gemini-helium", "teacher-simulator-v1", "deepseek:retirado"])).toEqual(["Gemini Helium", "Simulador", "retirado"])
  })
})

describe("the summary for the charts", () => {
  const uses = ["chat", "documento", "correo"].map((name, index) => ({ id: name, code: null, name, chats: 1, questions: 2 + index, usd: 0.2 / (index + 1), average: 0.01 }))

  it("gives the totals, the days before to compare, each use by its name and every day, also the empty ones", async () => {
    const { usage, asked, scopes } = repository({ spendingSeries: async (_scope, unit) => (expect(unit).toBe("day"), [{ date: "2026-12-20", use: "chat", usd: 0.1 }, { date: "2026-12-20", use: "documento", usd: 0.05 }, { date: TODAY, use: "chat", usd: 0.02 }]) })
    const spending = usage.spending
    usage.spending = async (...given) => ({ ...(await spending(...given)), items: uses })

    const summary = await spendingSummary(usage, { range: "7" }, TODAY)

    expect(summary).toMatchObject({ range: "7", from: "2026-12-18", to: TODAY, unit: "day", previous_usd: 0.31, totals: { chats: 4, questions: 12, teachers: 3, cost_usd: 0.31, question_usd: 0.24 / 12 } })
    expect(scopes).toEqual([{ days: { from: "2026-12-18", to: TODAY } }, { days: { from: "2026-12-11", to: "2026-12-17" } }, { days: { from: "2026-12-18", to: TODAY } }])
    expect(asked).toEqual([{ group: "uso", page: 1, sort: null }])
    expect(summary.uses.map(({ use, name, times }) => [use, name, times])).toEqual([["chat", "Chat", 2], ["documento", "Lectura de documentos al subirlos", 3], ["correo", "correo", 4]])
    expect(summary.series).toHaveLength(7)
    expect(summary.series.filter(({ uses: spent }) => Object.keys(spent).length > 0)).toEqual([{ date: "2026-12-20", uses: { chat: 0.1, documento: 0.05 } }, { date: TODAY, uses: { chat: 0.02 } }])
  })

  it("starts everything on the first day something was spent, by month when it is long, without comparing", async () => {
    const all = async (first: string | null) => spendingSummary(repository({ firstSpending: async () => first, spendingSeries: async () => [{ date: "2026-11-01", use: "chat", usd: 0.1 }] }).usage, { range: "todo" }, TODAY)

    const long = await all("2025-11-20")
    expect(long).toMatchObject({ from: "2025-11-20", unit: "month", previous_usd: null })
    expect([long.series.length, long.series[0]!.date, long.series.at(-1)!.date]).toEqual([14, "2025-11-01", "2026-12-01"])
    expect(long.series.find(({ date }) => date === "2026-11-01")!.uses).toEqual({ chat: 0.1 })
    expect(await all("2026-12-20")).toMatchObject({ from: "2026-12-20", unit: "day", series: { length: 5 } })
    expect(await all(null)).toMatchObject({ from: TODAY, series: { length: 1 } })
  })

  it("has nothing to compare or to divide when nothing was spent", async () => {
    const { usage } = repository({ spendingTotals: async () => ({ chats: 0, questions: 0, teachers: 0, usd: 0, asked: 0 }), spending: async () => ({ total: 0, items: [] }) })
    expect(await spendingSummary(usage, {}, TODAY)).toMatchObject({ range: "30", previous_usd: null, uses: [], totals: { cost_usd: 0, question_usd: null } })
  })
})
