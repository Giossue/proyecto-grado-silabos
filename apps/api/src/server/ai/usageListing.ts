import { ASSISTANT_CHAT_SORTS, ASSISTANT_SPENDING_SORTS, listSortOf, type AssistantChatSort, type AssistantSpendingSort, type ListSort } from "@silabos/shared/schemas/listSort"
import { spendingGroupFrom, type SpendingGroup } from "@silabos/shared/schemas/assistantUsage"
import type { ChatState } from "@silabos/shared/lib/assistantChatState"
import { assistantModelLabel } from "@silabos/shared/lib/assistantProviders"
import { isUuid } from "../academic/structure"
import { phpString, phpTrim, record, type PhpRecord } from "../configuration/phpValues"
import { lengthAwarePaginator, resolveCurrentPage } from "../http/pagination"
import type { QueryParams } from "../http/request"
import { ANSWER } from "./assistantShared"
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

export type TimedMessage = TeacherMessage & { seconds: number | null }
export type SpendingRow = { id: string | null; name: string | null; chats: number; questions: number; usd: number | null; average: number | null }
export type UsageTotals = { chats: number; questions: number; usd: number | null }
type Named = { id: string; name: string }
export type UsageOptions = { periods: { id: string; code: string }[]; faculties: Named[]; careers: Named[]; teacher: Named | null }

export interface AssistantUsageRepository {
  chats(filters: UsageFilters, page: number, perPage: number, sort: ListSort<AssistantChatSort>): Promise<{ total: number; items: ChatRow[] }>
  spending(group: SpendingGroup, filters: UsageFilters, page: number, perPage: number, sort: ListSort<AssistantSpendingSort>): Promise<{ total: number; items: SpendingRow[] }>
  totals(filters: UsageFilters): Promise<UsageTotals>
  cards(filters: UsageFilters): Promise<{ documents: number; usd: number }>
  options(teacherId: string | null): Promise<UsageOptions>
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

const nameOf = (group: SpendingGroup, name: string | null): string => (group === "modelo" ? assistantModelLabel(name ?? "") : (name ?? assistantModelLabel("")))

export async function spendingListing(usage: AssistantUsageRepository, { path, query }: Links, input: Input) {
  const filters = filtersOf(input)
  const group = spendingGroupFrom(input.group)
  const currentPage = resolveCurrentPage(query.get("page") ?? null)
  const [{ total, items }, totals, cards, options] = await Promise.all([
    usage.spending(group, filters, currentPage, PER_PAGE, listSortOf(ASSISTANT_SPENDING_SORTS, input.sort, input.dir)),
    usage.totals(filters),
    usage.cards(filters),
    usage.options(filters.teacherId),
  ])
  const data = items.map(({ id, name, chats, questions, usd, average }) => ({ id, name: nameOf(group, name), chats, questions, average_usd: average, cost_usd: usd }))
  return {
    group,
    spending: lengthAwarePaginator({ items: data, total, perPage: PER_PAGE, currentPage, path, query }),
    totals: totalsView(totals),
    cards: { documents: cards.documents, cost_usd: cards.usd },
    ...options,
  }
}

const count = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0)

function tokensOf(stored: unknown) {
  const { prompt, cached, completion } = record(stored)
  return { input: count(prompt), cached: count(cached), output: count(completion) }
}

function toolsOf({ traza }: PhpRecord): string[] {
  return (Array.isArray(traza) ? traza : []).flatMap((step: unknown) => {
    const { funcion } = record(step)
    return typeof funcion === "string" && funcion !== ANSWER ? [funcion] : []
  })
}

function usageOf({ role, content, seconds }: TimedMessage) {
  if (role !== "asistente" || content.uso === undefined) return null
  return {
    model: assistantModelLabel(phpString(content.version_pasarela ?? "")),
    seconds: seconds === null ? null : Math.max(0, Math.round(seconds)),
    tools: toolsOf(content),
    chat: tokensOf(content.uso),
    documents: content.uso_documentos === undefined ? null : { times: count(record(content.uso_documentos).veces), ...tokensOf(content.uso_documentos) },
    cost_usd: typeof content.costo_usd === "number" ? content.costo_usd : null,
  }
}

export async function chatDetail(usage: AssistantUsageRepository, id: string, now: number) {
  const found = isUuid(id) ? await usage.chat(id) : null
  if (found === null) return null
  const { messages, ...row } = found
  return { chat: chatView(row), messages: messages.map((message) => ({ ...messageView(message, now), usage: usageOf(message) })) }
}
