import { api } from "@/api/client"
import type { TeacherAssistantMessage } from "@/api/teacherAssistant"
import type { PaginationMeta } from "@/types/pagination"
import type { ChatState } from "@silabos/shared/lib/assistantChatState"
import type { SpendingGroup, SpendingRange } from "@silabos/shared/schemas/assistantUsage"

export type AssistantTotals = { chats: number; questions: number; cost_usd: number | null }

export type AssistantUsageOptions = {
  periods: Array<{ id: string; code: string }>
  faculties: Array<{ id: string; name: string }>
  careers: Array<{ id: string; name: string }>
  teacher: { id: string; name: string } | null
}

export type AssistantChat = {
  id: string
  teacher: string
  subject: string
  code: string
  parallel: string
  career: string
  faculty: string | null
  period: string
  questions: number
  cost_usd: number | null
  started_at: string
  last_at: string
  state: ChatState
  state_reason: string | null
  state_at: string | null
}

type Tokens = { input: number; cached: number; output: number }

export type AssistantAnswerUsage = {
  model: string
  seconds: number | null
  chat: Tokens
  documents: (Tokens & { times: number }) | null
  internet: { times: number } | null
  cost_usd: number | null
}

export type AssistantChatMessage = TeacherAssistantMessage & { usage: AssistantAnswerUsage | null }

export type AssistantSpendingItem = { id: string | null; name: string; chats: number; questions: number; average_usd: number | null; cost_usd: number | null }

export type AssistantChatsPage = AssistantUsageOptions & { chats: PaginationMeta & { data: AssistantChat[] }; totals: AssistantTotals }

export type AssistantSpendingPage = {
  group: SpendingGroup
  spending: PaginationMeta & { data: AssistantSpendingItem[] }
}

export type AssistantSpendingUse = { use: string; name: string; times: number; average_usd: number | null; cost_usd: number }

export type AssistantSpendingSummary = {
  range: SpendingRange
  from: string
  to: string
  unit: "day" | "month"
  totals: { chats: number; questions: number; cost_usd: number; question_usd: number | null }
  previous_usd: number | null
  uses: AssistantSpendingUse[]
  series: Array<{ date: string; uses: Record<string, number> }>
}

export type AssistantBalance = { provider: string; amount: number; currency: string; days: number | null }

export type AssistantUsageFilters = { q?: string; period?: string; faculty?: string; career?: string; teacher?: string; state?: string; range?: string; group?: string; sort?: string; dir?: string; page?: number }

const withQuery = (path: string, { page, ...filters }: AssistantUsageFilters): string => {
  const query = new URLSearchParams(Object.entries(filters).filter((entry): entry is [string, string] => Boolean(entry[1]) && entry[1] !== "all"))
  if (page && page > 1) query.set("page", String(page))
  return query.size ? `${path}?${query}` : path
}

export const getAssistantChats = (filters: AssistantUsageFilters = {}) => api<AssistantChatsPage>(withQuery("/admin/assistant/chats", filters))

export const getAssistantSpending = (filters: AssistantUsageFilters = {}) => api<AssistantSpendingPage>(withQuery("/admin/assistant/spending", filters))

export const getAssistantSpendingSummary = (range: string) => api<AssistantSpendingSummary>(withQuery("/admin/assistant/spending/summary", { range }))

export const getAssistantBalance = () => api<{ balance: AssistantBalance | null }>("/admin/assistant/balance")

export const getAssistantChat = (id: string) => api<{ chat: AssistantChat; messages: AssistantChatMessage[] }>(`/admin/assistant/chats/${encodeURIComponent(id)}`)
