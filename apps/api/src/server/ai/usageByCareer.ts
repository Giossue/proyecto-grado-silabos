import type { ChatState } from "@silabos/shared/lib/assistantChatState"
import { assistantModelLabel } from "@silabos/shared/lib/assistantProviders"
import type { AssistantUse } from "@silabos/shared/lib/assistantUses"
import { isUuid } from "../academic/structure"
import type { StoredConsumption } from "./consumption"
import { roundedCost } from "./cost"
import { messageView } from "./teacherAssistantRoutes"
import type { TeacherMessage } from "./teacherAssistantStore"
import { spendingSummary, type SpendingInput, type SpendingRepository } from "./usageListing"

export const INSTITUTIONAL = "institucional"
const TOP_TEACHERS = 5

export type UsageCareer = { id: string; code: string; name: string; faculty: string }
export type CareerRow = Partial<UsageCareer> & { teachers: number; questions: number; documents: number; usd: number; lastAt: string }
/** Everything one teacher asked about one section in one period, however many chats it took. */
export type ThreadRow = {
  teacherId: string
  teacher: string
  parallelId: string
  periodId: string
  period: string
  subject: string
  parallel: string
  career: string
  careerCode: string | null
  questions: number
  usd: number | null
  lastAt: string
}
export type DocumentRow = { id: string; name: string | null; person: string | null; period: string | null; usd: number; readAt: string }
export type TimedMessage = TeacherMessage & { seconds: number | null; consumption: StoredConsumption[] }
export type ConversationChat = { id: string; startedAt: string; state: ChatState; reason: string | null; endedAt: string | null; messages: TimedMessage[] }
type Person = { id: string; name: string }

export interface AssistantUsageRepository extends SpendingRepository {
  periods(): Promise<{ id: string; code: string }[]>
  careers(periodId: string | null): Promise<CareerRow[]>
  career(code: string): Promise<UsageCareer | null>
  threads(of: { careerId: string } | { teacherId: string }): Promise<ThreadRow[]>
  documents(careerId: string | null): Promise<DocumentRow[]>
  teacher(id: string): Promise<Person | null>
  conversation(teacherId: string, parallelId: string, periodId: string): Promise<ConversationChat[]>
}

const threadView = ({ teacherId, parallelId, periodId, careerCode, usd, lastAt, ...row }: ThreadRow) => ({ teacher_id: teacherId, parallel_id: parallelId, period_id: periodId, career_code: careerCode, ...row, cost_usd: usd, last_at: lastAt })

export async function usageByCareer(usage: AssistantUsageRepository, input: { period?: unknown }) {
  const [periods, careers] = await Promise.all([usage.periods(), usage.careers(typeof input.period === "string" && isUuid(input.period) ? input.period : null)])
  return { periods, careers: careers.map(({ id = null, code = null, name = null, faculty = null, usd, lastAt, ...counts }) => ({ id, code, name, faculty, ...counts, cost_usd: usd, last_at: lastAt })) }
}

/** The career a page is about: `null` for the institutional documents and `undefined` when there is no such career. */
const careerOf = async (usage: AssistantUsageRepository, code: string): Promise<UsageCareer | null | undefined> => (code.toLowerCase() === INSTITUTIONAL ? null : ((await usage.career(code)) ?? undefined))

export async function careerUsage(usage: AssistantUsageRepository, code: string) {
  const career = await careerOf(usage, code)
  if (career === undefined) return null
  const [threads, documents] = await Promise.all([career === null ? [] : usage.threads({ careerId: career.id }), usage.documents(career?.id ?? null)])
  return { career, threads: threads.map(threadView), documents: documents.map(({ usd, readAt, ...row }) => ({ ...row, cost_usd: usd, read_at: readAt })) }
}

export async function careerSummary(usage: AssistantUsageRepository, code: string, input: SpendingInput, today: string) {
  const career = await careerOf(usage, code)
  if (career === undefined) return null
  const scope = { careerId: career?.id ?? null }
  const summary = await spendingSummary(usage, input, today, scope)
  const { items } = await usage.spending("docente", { days: { from: summary.from, to: summary.to }, ...scope }, 1, TOP_TEACHERS, null)
  return { career, summary, people: items.map(({ id, name, chats, usd }) => ({ id, name: name ?? "Cuenta eliminada", chats, cost_usd: usd ?? 0 })) }
}

export async function teacherUsage(usage: AssistantUsageRepository, id: string) {
  const teacher = isUuid(id) ? await usage.teacher(id) : null
  return teacher === null ? null : { teacher, threads: (await usage.threads({ teacherId: teacher.id })).map(threadView) }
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

export async function teacherConversation(usage: AssistantUsageRepository, teacherId: string, parallelId: string, periodId: string, now: number) {
  const chats = [teacherId, parallelId, periodId].every(isUuid) ? await usage.conversation(teacherId, parallelId, periodId) : []
  if (chats.length === 0) return null
  return {
    chats: chats.map(({ id, startedAt, state, reason, endedAt, messages }) => ({
      id,
      started_at: startedAt,
      state,
      state_reason: reason,
      state_at: endedAt,
      messages: messages.map((message) => ({ ...messageView(message, now), usage: usageOf(message) })),
    })),
  }
}
