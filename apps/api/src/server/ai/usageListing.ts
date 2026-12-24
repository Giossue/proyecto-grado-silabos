import { ASSISTANT_CHAT_SORTS, ASSISTANT_SPENDING_SORTS, listSortOf, type AssistantChatSort, type AssistantSpendingSort, type ListSort } from "@silabos/shared/schemas/listSort"
import { spendingGroupFrom, spendingRangeFrom, type SpendingGroup, type SpendingRange } from "@silabos/shared/schemas/assistantUsage"
import type { ChatState } from "@silabos/shared/lib/assistantChatState"
import { assistantModelLabel } from "@silabos/shared/lib/assistantProviders"
import { assistantUseLabel, type AssistantUse } from "@silabos/shared/lib/assistantUses"
import { isUuid } from "../academic/structure"
import { phpTrim } from "../configuration/phpValues"
import { lengthAwarePaginator, resolveCurrentPage } from "../http/pagination"
import type { QueryParams } from "../http/request"
import type { StoredConsumption } from "./consumption"
import { roundedCost } from "./cost"
import { messageView } from "./teacherAssistantRoutes"
import type { TeacherMessage } from "./teacherAssistantStore"

export type UsageFilters = { search: string | null; periodId: string | null; facultyId: string | null; careerId: string | null; teacherId: string | null; state: string | null }
/** Whole days in the time zone of the institution, both included. */
export type SpendingDays = { from: string; to: string }
export type SpendingUnit = "day" | "month"
export type SpendingView = SpendingGroup | "uso"

export type ChatRow = {
  id: string
  teacher: string
  subject: string
  code: string
  parallel: string
  career: string
  faculty: string | null
  period: string
  questions: number
  usd: number | null
  startedAt: string
  lastAt: string
  state: ChatState
  reason: string | null
  endedAt: string | null
}

export type TimedMessage = TeacherMessage & { seconds: number | null; consumption: StoredConsumption[] }
export type SpendingRow = { id: string | null; name: string | null; chats: number; questions: number; usd: number | null; average: number | null }
export type UsageTotals = { chats: number; questions: number; usd: number | null }
export type SpendingTotals = UsageTotals & { usd: number; asked: number }
export type SpendingPoint = { date: string; use: string; usd: number }
type Named = { id: string; name: string }
export type UsageOptions = { periods: { id: string; code: string }[]; faculties: Named[]; careers: Named[]; teacher: Named | null }

export interface AssistantUsageRepository {
  chats(filters: UsageFilters, page: number, perPage: number, sort: ListSort<AssistantChatSort>): Promise<{ total: number; items: ChatRow[] }>
  spending(group: SpendingView, days: SpendingDays | null, page: number, perPage: number, sort: ListSort<AssistantSpendingSort>): Promise<{ total: number; items: SpendingRow[] }>
  totals(filters: UsageFilters): Promise<UsageTotals>
  spendingTotals(days: SpendingDays | null): Promise<SpendingTotals>
  spendingSeries(days: SpendingDays | null, unit: SpendingUnit): Promise<SpendingPoint[]>
  firstSpending(days: SpendingDays | null): Promise<string | null>
  options(teacherId: string | null): Promise<UsageOptions>
  chat(id: string): Promise<(ChatRow & { messages: TimedMessage[] }) | null>
}

type Links = { path: string; query: QueryParams }
type Input = Partial<Record<"q" | "period" | "faculty" | "career" | "teacher" | "state" | "group" | "range" | "sort" | "dir", unknown>>

const PER_PAGE = 20

const textOrNull = (value: unknown): string | null => {
  const text = typeof value === "string" ? phpTrim(value) : ""
  return text === "" ? null : text
}

const filtersOf = (input: Input): UsageFilters => ({
  search: textOrNull(input.q),
  periodId: textOrNull(input.period),
  facultyId: textOrNull(input.faculty),
  careerId: textOrNull(input.career),
  teacherId: textOrNull(input.teacher),
  state: textOrNull(input.state),
})

const chatView = ({ usd, startedAt, lastAt, reason, endedAt, ...row }: ChatRow) => ({ ...row, cost_usd: usd, started_at: startedAt, last_at: lastAt, state_reason: reason, state_at: endedAt })
const totalsView = ({ usd, ...totals }: UsageTotals) => ({ ...totals, cost_usd: usd })

export async function chatsListing(usage: AssistantUsageRepository, { path, query }: Links, input: Input) {
  const filters = filtersOf(input)
  const currentPage = resolveCurrentPage(query.get("page") ?? null)
  const [{ total, items }, totals, options] = await Promise.all([usage.chats(filters, currentPage, PER_PAGE, listSortOf(ASSISTANT_CHAT_SORTS, input.sort, input.dir)), usage.totals(filters), usage.options(filters.teacherId)])
  return { chats: lengthAwarePaginator({ items: items.map(chatView), total, perPage: PER_PAGE, currentPage, path, query }), totals: totalsView(totals), ...options }
}

const NAMELESS: Record<SpendingView, string> = { uso: "Otro", periodo: "Sin período", facultad: "Institucional", carrera: "Institucional", docente: "Cuenta eliminada", modelo: "Sin modelo (internet)" }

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

export async function spendingSummary(usage: AssistantUsageRepository, input: Input, today: string) {
  const range = spendingRangeFrom(input.range)
  const chosen = daysOf(range, today)
  const days = chosen ?? { from: (await usage.firstSpending(null)) ?? today, to: today }
  const unit: SpendingUnit = lengthOf(days) > LONGEST_BY_DAY ? "month" : "day"
  const before = chosen === null ? null : { from: shifted(chosen.from, -lengthOf(chosen)), to: shifted(chosen.from, -1) }
  const [totals, previous, uses, series] = await Promise.all([
    usage.spendingTotals(days),
    before === null ? null : usage.spendingTotals(before),
    usage.spending("uso", days, 1, PER_PAGE, null),
    usage.spendingSeries(days, unit),
  ])
  return {
    range,
    ...days,
    unit,
    totals: { chats: totals.chats, questions: totals.questions, cost_usd: totals.usd, question_usd: totals.questions === 0 ? null : totals.asked / totals.questions },
    previous_usd: previous === null || previous.usd === 0 ? null : previous.usd,
    uses: uses.items.map(({ id, name, questions, usd, average }) => ({ use: id ?? "", name: nameOf("uso", name), times: questions, average_usd: average, cost_usd: usd ?? 0 })),
    series: pointsOf(days, unit).map((date) => ({ date, uses: Object.fromEntries(series.filter((point) => point.date === date).map(({ use, usd }) => [use, usd])) })),
  }
}

export async function spendingListing(usage: AssistantUsageRepository, { path, query }: Links, input: Input, today: string) {
  const group = spendingGroupFrom(input.group)
  const currentPage = resolveCurrentPage(query.get("page") ?? null)
  const { total, items } = await usage.spending(group, daysOf(spendingRangeFrom(input.range), today), currentPage, PER_PAGE, listSortOf(ASSISTANT_SPENDING_SORTS, input.sort, input.dir))
  const data = items.map(({ id, name, chats, questions, usd, average }) => ({ id, name: nameOf(group, name), chats, questions, average_usd: average, cost_usd: usd }))
  return {
    group,
    spending: lengthAwarePaginator({ items: data, total, perPage: PER_PAGE, currentPage, path, query }),
  }
}

function usageOf({ role, consumption, seconds }: TimedMessage) {
  const of = (use: AssistantUse) => consumption.find((spent) => spent.use === use)
  const chat = of("chat")
  if (role !== "asistente" || chat === undefined) return null
  const [documents, internet] = [of("lectura"), of("busqueda")]
  const tokens = ({ input, cached, output }: StoredConsumption) => ({ input, cached, output })
  return {
    model: assistantModelLabel(chat.model ?? ""),
    seconds: seconds === null ? null : Math.max(0, Math.round(seconds)),
    chat: tokens(chat),
    documents: documents === undefined ? null : { times: documents.times, ...tokens(documents) },
    internet: internet === undefined ? null : { times: internet.times },
    cost_usd: roundedCost(consumption.reduce((sum, { usd }) => sum + usd, 0)),
  }
}

export async function chatDetail(usage: AssistantUsageRepository, id: string, now: number) {
  const found = isUuid(id) ? await usage.chat(id) : null
  if (found === null) return null
  const { messages, ...row } = found
  return { chat: chatView(row), messages: messages.map((message) => ({ ...messageView(message, now), usage: usageOf(message) })) }
}
