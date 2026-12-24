import { ASSISTANT_CHAT_SORTS, ASSISTANT_SPENDING_SORTS, listSortOf, type AssistantChatSort, type AssistantSpendingSort, type ListSort } from "@silabos/shared/schemas/listSort"
import { spendingGroupFrom, type SpendingGroup } from "@silabos/shared/schemas/assistantUsage"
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
type Named = { id: string; name: string }
export type UsageOptions = { periods: { id: string; code: string }[]; faculties: Named[]; careers: Named[]; teacher: Named | null }

export interface AssistantUsageRepository {
  chats(filters: UsageFilters, page: number, perPage: number, sort: ListSort<AssistantChatSort>): Promise<{ total: number; items: ChatRow[] }>
  spending(group: SpendingGroup, filters: UsageFilters, page: number, perPage: number, sort: ListSort<AssistantSpendingSort>): Promise<{ total: number; items: SpendingRow[] }>
  totals(filters: UsageFilters): Promise<UsageTotals>
  spendingTotals(filters: UsageFilters): Promise<UsageTotals>
  options(teacherId: string | null, spending?: boolean): Promise<UsageOptions>
  chat(id: string): Promise<(ChatRow & { messages: TimedMessage[] }) | null>
}

type Links = { path: string; query: QueryParams }
type Input = Partial<Record<"q" | "period" | "faculty" | "career" | "teacher" | "state" | "group" | "sort" | "dir", unknown>>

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

const NAMELESS: Record<SpendingGroup, string> = { uso: "Otro", periodo: "Sin período", facultad: "Institucional", carrera: "Institucional", docente: "Cuenta eliminada", modelo: "Sin modelo (internet)" }

function nameOf(group: SpendingGroup, name: string | null): string {
  if (name === null) return NAMELESS[group]
  if (group === "uso") return assistantUseLabel(name)
  return group === "modelo" ? assistantModelLabel(name) : name
}

export async function spendingListing(usage: AssistantUsageRepository, { path, query }: Links, input: Input) {
  const filters = filtersOf(input)
  const group = spendingGroupFrom(input.group)
  const currentPage = resolveCurrentPage(query.get("page") ?? null)
  const [{ total, items }, totals, options] = await Promise.all([
    usage.spending(group, filters, currentPage, PER_PAGE, listSortOf(ASSISTANT_SPENDING_SORTS, input.sort, input.dir)),
    usage.spendingTotals(filters),
    usage.options(filters.teacherId, true),
  ])
  const data = items.map(({ id, name, chats, questions, usd, average }) => ({ id, name: nameOf(group, name), chats, questions, average_usd: average, cost_usd: usd }))
  return {
    group,
    spending: lengthAwarePaginator({ items: data, total, perPage: PER_PAGE, currentPage, path, query }),
    totals: totalsView(totals),
    ...options,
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
