import { getAssistantBalance, getAssistantChat, getAssistantChats, getAssistantSpending, getAssistantSpendingSummary } from "@/api/assistantUsage"
import { withSortParams } from "@/composables/useServerSort"

export type AssistantChatFilters = { q: string; period: string; faculty: string; career: string; teacher: string; state: string; sort: string; dir: string }
export type AssistantSpendingFilters = { range: string; group: string; sort: string; dir: string }

export const assistantUsageKeys = {
  chats: (page: number, filters: AssistantChatFilters) => ["assistant-usage", "chats", page, filters] as const,
  spending: (page: number, filters: AssistantSpendingFilters) => ["assistant-usage", "spending", page, filters] as const,
  summary: (range: string) => ["assistant-usage", "summary", range] as const,
  chat: (id: string) => ["assistant-usage", "chat", id] as const,
  balance: () => ["assistant-usage", "balance"] as const,
}

export const assistantChatsQuery = (page: number, filters: AssistantChatFilters) => ({
  queryKey: assistantUsageKeys.chats(page, filters),
  queryFn: () => getAssistantChats({ ...withSortParams(filters), page }),
})

export const assistantSpendingQuery = (page: number, filters: AssistantSpendingFilters) => ({
  queryKey: assistantUsageKeys.spending(page, filters),
  queryFn: () => getAssistantSpending({ ...withSortParams(filters), page }),
})

export const assistantSpendingSummaryQuery = (range: string) => ({
  queryKey: assistantUsageKeys.summary(range),
  queryFn: () => getAssistantSpendingSummary(range),
})

export const assistantBalanceQuery = () => ({
  queryKey: assistantUsageKeys.balance(),
  queryFn: () => getAssistantBalance().then(({ balance }) => balance, () => null),
  staleTime: 60_000,
})

export const assistantChatQuery = (id: string) => ({
  queryKey: assistantUsageKeys.chat(id),
  queryFn: () => getAssistantChat(id),
})
