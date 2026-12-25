import { ASSISTANT_SPENDING_SORTS, listSortOf, type AssistantSpendingSort, type ListSort } from "@silabos/shared/schemas/listSort"
import { spendingGroupFrom, spendingRangeFrom, type SpendingGroup, type SpendingRange } from "@silabos/shared/schemas/assistantUsage"
import { assistantModelLabel } from "@silabos/shared/lib/assistantProviders"
import { assistantUseLabel } from "@silabos/shared/lib/assistantUses"
import { lengthAwarePaginator, resolveCurrentPage } from "../http/pagination"
import type { QueryParams } from "../http/request"

/** Whole days in the time zone of the institution, both included. */
export type SpendingDays = { from: string; to: string }
export type SpendingUnit = "day" | "month"
export type SpendingView = SpendingGroup | "uso"

/** `careerId` is absent for everything and null for what belongs to no career: the institutional documents. */
export type SpendingScope = { days: SpendingDays | null; careerId?: string | null }

export type SpendingRow = { id: string | null; name: string | null; chats: number; questions: number; usd: number | null; average: number | null; code: string | null }
export type SpendingTotals = { chats: number; questions: number; teachers: number; usd: number; asked: number }
export type SpendingPoint = { date: string; use: string; usd: number }
export interface SpendingRepository {
  spending(group: SpendingView, scope: SpendingScope, page: number, perPage: number, sort: ListSort<AssistantSpendingSort>): Promise<{ total: number; items: SpendingRow[] }>
  spendingTotals(scope: SpendingScope): Promise<SpendingTotals>
  spendingSeries(scope: SpendingScope, unit: SpendingUnit): Promise<SpendingPoint[]>
  firstSpending(scope: SpendingScope): Promise<string | null>
}

type Links = { path: string; query: QueryParams }
export type SpendingInput = Partial<Record<"group" | "range" | "sort" | "dir", unknown>>

const PER_PAGE = 20

const NAMELESS: Record<SpendingView, string> = { uso: "Otro", periodo: "Sin periodo", facultad: "Institucional", carrera: "Institucional", docente: "Cuenta eliminada", modelo: "Sin modelo (internet)" }

function nameOf(group: SpendingView, name: string | null): string {
  if (name === null) return NAMELESS[group]
  if (group === "uso") return assistantUseLabel(name)
  return group === "modelo" ? assistantModelLabel(name) : name
}

const DAY = 86_400_000
const LONGEST_BY_DAY = 92

const shifted = (date: string, days: number): string => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10)
const lengthOf = ({ from, to }: SpendingDays): number => Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1

function daysOf(range: SpendingRange, today: string): SpendingDays | null {
  return range === "todo" ? null : { from: shifted(today, 1 - Number(range)), to: today }
}

function pointsOf({ from, to }: SpendingDays, unit: SpendingUnit): string[] {
  if (unit === "day") return Array.from({ length: lengthOf({ from, to }) }, (_, index) => shifted(from, index))
  const [year, month] = from.split("-").map(Number) as [number, number]
  const [lastYear, lastMonth] = to.split("-").map(Number) as [number, number]
  return Array.from({ length: (lastYear - year) * 12 + lastMonth - month + 1 }, (_, index) => new Date(Date.UTC(year, month - 1 + index, 1)).toISOString().slice(0, 10))
}

export async function spendingSummary(usage: SpendingRepository, input: SpendingInput, today: string, career: Pick<SpendingScope, "careerId"> = {}) {
  const range = spendingRangeFrom(input.range)
  const chosen = daysOf(range, today)
  const days = chosen ?? { from: (await usage.firstSpending({ days: null, ...career })) ?? today, to: today }
  const unit: SpendingUnit = lengthOf(days) > LONGEST_BY_DAY ? "month" : "day"
  const before = chosen === null ? null : { from: shifted(chosen.from, -lengthOf(chosen)), to: shifted(chosen.from, -1) }
  const [totals, previous, uses, series] = await Promise.all([
    usage.spendingTotals({ days, ...career }),
    before === null ? null : usage.spendingTotals({ days: before, ...career }),
    usage.spending("uso", { days, ...career }, 1, PER_PAGE, null),
    usage.spendingSeries({ days, ...career }, unit),
  ])
  return {
    range,
    ...days,
    unit,
    totals: { chats: totals.chats, questions: totals.questions, teachers: totals.teachers, cost_usd: totals.usd, question_usd: totals.questions === 0 ? null : totals.asked / totals.questions },
    previous_usd: previous === null || previous.usd === 0 ? null : previous.usd,
    uses: uses.items.map(({ id, name, questions, usd, average }) => ({ use: id ?? "", name: nameOf("uso", name), times: questions, average_usd: average, cost_usd: usd ?? 0 })),
    series: pointsOf(days, unit).map((date) => ({ date, uses: Object.fromEntries(series.filter((point) => point.date === date).map(({ use, usd }) => [use, usd])) })),
  }
}

export async function spendingListing(usage: SpendingRepository, { path, query }: Links, input: SpendingInput, today: string) {
  const group = spendingGroupFrom(input.group)
  const currentPage = resolveCurrentPage(query.get("page") ?? null)
  const { total, items } = await usage.spending(group, { days: daysOf(spendingRangeFrom(input.range), today) }, currentPage, PER_PAGE, listSortOf(ASSISTANT_SPENDING_SORTS, input.sort, input.dir))
  const data = items.map(({ id, code, name, chats, questions, usd, average }) => ({ id, code, name: nameOf(group, name), chats, questions, average_usd: average, cost_usd: usd }))
  return {
    group,
    spending: lengthAwarePaginator({ items: data, total, perPage: PER_PAGE, currentPage, path, query }),
  }
}
