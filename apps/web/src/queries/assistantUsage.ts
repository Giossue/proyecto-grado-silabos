import { getAssistantBalance, getAssistantCareer, getAssistantCareerSummary, getAssistantConversation, getAssistantSpending, getAssistantSpendingSummary, getAssistantTeacher, getAssistantUsage } from "@/api/assistantUsage"
import { withSortParams } from "@/composables/useServerSort"

export type AssistantSpendingFilters = { range: string; group: string; sort: string; dir: string }

export const assistantUsageKeys = {
  careers: (period: string) => ["assistant-usage", "careers", period] as const,
  career: (code: string) => ["assistant-usage", "career", code.toLowerCase()] as const,
  careerSummary: (code: string, range: string) => ["assistant-usage", "career", code.toLowerCase(), "summary", range] as const,
  teacher: (id: string) => ["assistant-usage", "teacher", id] as const,
  conversation: (teacher: string, parallel: string, period: string) => ["assistant-usage", "teacher", teacher, parallel, period] as const,
  spending: (page: number, filters: AssistantSpendingFilters) => ["assistant-usage", "spending", page, filters] as const,
  summary: (range: string) => ["assistant-usage", "summary", range] as const,
  balance: () => ["assistant-usage", "balance"] as const,
}

export const assistantUsageQuery = (period: string) => ({ queryKey: assistantUsageKeys.careers(period), queryFn: () => getAssistantUsage(period) })

export const assistantCareerQuery = (code: string) => ({ queryKey: assistantUsageKeys.career(code), queryFn: () => getAssistantCareer(code) })

export const assistantCareerSummaryQuery = (code: string, range: string) => ({ queryKey: assistantUsageKeys.careerSummary(code, range), queryFn: () => getAssistantCareerSummary(code, range) })

export const assistantTeacherQuery = (id: string) => ({ queryKey: assistantUsageKeys.teacher(id), queryFn: () => getAssistantTeacher(id) })

export const assistantConversationQuery = (teacher: string, parallel: string, period: string) => ({ queryKey: assistantUsageKeys.conversation(teacher, parallel, period), queryFn: () => getAssistantConversation(teacher, parallel, period) })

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
