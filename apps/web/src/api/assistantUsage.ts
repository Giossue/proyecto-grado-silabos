import { api } from "@/api/client"
import type { TeacherAssistantMessage } from "@/api/teacherAssistant"
import type { PaginationMeta } from "@/types/pagination"
import type { ChatState } from "@silabos/shared/lib/assistantChatState"
import type { SpendingGroup, SpendingRange } from "@silabos/shared/schemas/assistantUsage"

export type AssistantPeriod = { id: string; code: string }

export type AssistantCareerRow = {
  id: string | null
  code: string | null
  name: string | null
  faculty: string | null
  teachers: number
  questions: number
  documents: number
  cost_usd: number
  last_at: string
}

export type AssistantUsage = { periods: AssistantPeriod[]; careers: AssistantCareerRow[] }

export type AssistantThread = {
  teacher_id: string
  teacher: string
  parallel_id: string
  period_id: string
  period: string
  subject: string
  parallel: string
  career: string
  career_code: string | null
  questions: number
  cost_usd: number | null
  last_at: string
}

export type AssistantReadDocument = { id: string; name: string | null; person: string | null; period: string | null; cost_usd: number; read_at: string }

export type AssistantCareer = { id: string; code: string; name: string; faculty: string }

export type AssistantCareerUsage = { career: AssistantCareer | null; threads: AssistantThread[]; documents: AssistantReadDocument[] }

export type AssistantCareerSummary = { career: AssistantCareer | null; summary: AssistantSpendingSummary; people: Array<{ id: string | null; name: string; chats: number; cost_usd: number }> }

export type AssistantTeacherUsage = { teacher: { id: string; name: string }; threads: AssistantThread[] }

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

export type AssistantConversationChat = { id: string; started_at: string; state: ChatState; state_reason: string | null; state_at: string | null; messages: AssistantChatMessage[] }

export type AssistantSpendingItem = { id: string | null; code: string | null; name: string; chats: number; questions: number; average_usd: number | null; cost_usd: number | null }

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
  totals: { chats: number; questions: number; teachers: number; cost_usd: number; question_usd: number | null }
  previous_usd: number | null
  uses: AssistantSpendingUse[]
  series: Array<{ date: string; uses: Record<string, number> }>
}

export type AssistantBalance = { provider: string; amount: number; currency: string; days: number | null }

export type AssistantUsageFilters = { period?: string; range?: string; group?: string; sort?: string; dir?: string; page?: number }

const withQuery = (path: string, { page, ...filters }: AssistantUsageFilters): string => {
  const query = new URLSearchParams(Object.entries(filters).filter((entry): entry is [string, string] => Boolean(entry[1]) && entry[1] !== "all"))
  if (page && page > 1) query.set("page", String(page))
  return query.size ? `${path}?${query}` : path
}

export const getAssistantSpending = (filters: AssistantUsageFilters = {}) => api<AssistantSpendingPage>(withQuery("/admin/assistant/spending", filters))

export const getAssistantSpendingSummary = (range: string) => api<AssistantSpendingSummary>(withQuery("/admin/assistant/spending/summary", { range }))

export const getAssistantBalance = () => api<{ balance: AssistantBalance | null }>("/admin/assistant/balance")

export const getAssistantUsage = (period: string) => api<AssistantUsage>(withQuery("/admin/assistant/usage", { period }))

const careerPath = (code: string): string => `/admin/assistant/usage/careers/${encodeURIComponent(code)}`

export const getAssistantCareer = (code: string) => api<AssistantCareerUsage>(careerPath(code))

export const getAssistantCareerSummary = (code: string, range: string) => api<AssistantCareerSummary>(withQuery(`${careerPath(code)}/summary`, { range }))

export const getAssistantTeacher = (id: string) => api<AssistantTeacherUsage>(`/admin/assistant/usage/teachers/${encodeURIComponent(id)}`)

export const getAssistantConversation = (teacher: string, parallel: string, period: string) =>
  api<{ chats: AssistantConversationChat[] }>(`/admin/assistant/usage/teachers/${encodeURIComponent(teacher)}/parallels/${encodeURIComponent(parallel)}/periods/${encodeURIComponent(period)}`)
