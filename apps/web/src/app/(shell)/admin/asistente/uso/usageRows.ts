import type { AssistantReadDocument, AssistantThread } from "@/api/assistantUsage"

export type TeacherRow = { id: string; name: string; subjects: number; questions: number; cost_usd: number; last_at: string }

export const INSTITUTIONAL = "institucional"
export const INSTITUTIONAL_NAME = "Institucional"

const later = (left: string, right: string): string => (Date.parse(left) >= Date.parse(right) ? left : right)

export function teachersOf(threads: AssistantThread[]): TeacherRow[] {
  const rows = new Map<string, TeacherRow>()
  for (const { teacher_id: id, teacher: name, questions, cost_usd, last_at } of threads) {
    const row = rows.get(id)
    rows.set(id, {
      id,
      name,
      subjects: (row?.subjects ?? 0) + 1,
      questions: (row?.questions ?? 0) + questions,
      cost_usd: (row?.cost_usd ?? 0) + (cost_usd ?? 0),
      last_at: row ? later(row.last_at, last_at) : last_at,
    })
  }
  return [...rows.values()]
}

export const threadKey = ({ parallel_id, period_id }: Pick<AssistantThread, "parallel_id" | "period_id">): string => `${parallel_id}.${period_id}`

export const periodsOf = (rows: Array<Pick<AssistantThread | AssistantReadDocument, "period">>): string[] => [...new Set(rows.flatMap(({ period }) => (period === null ? [] : [period])))]
