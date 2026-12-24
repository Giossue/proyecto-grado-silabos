import type { OptionBankEntry } from "@silabos/shared/lib/optionBank"
import { eligibleAssignments } from "../auth/activeRole"
import type { AppSession, SessionStore } from "../auth/types"
import type { PhpRecord } from "../configuration/phpValues"
import type { DraftSyllabus } from "../syllabus/draftField"
import { mayEdit, ROLE_TEACHER } from "../syllabus/policy"
import { NOT_ALLOWED, TEACHER_NOT_ALLOWED, userTag } from "./assistantShared"
import { assistantAvailable, type AiConfig } from "./config"
import { addedConsumption, modelId, type Consumption } from "./consumption"
import { NO_USAGE } from "./cost"
import type { DocumentReader } from "./documentReader"
import type { AiAgentGateway } from "./gateway"
import type { WebSearch } from "./webSearch"
import { runTeacherAssistant, TEACHER_UNAVAILABLE, type Expense, type TeacherOutcome, type TraceStep } from "./teacherAssistant"
import { OPEN_ANSWER_STATES, type TeacherAssistantStore, type TeacherMessage } from "./teacherAssistantStore"
import { readAssistantSnapshot } from "./teacherContext"

export const HISTORY_TURNS = 6
export const JOB_FAILED = "asistente_fallido"
export const PSEUDONYM_PREFIX = "doc"

export type TeacherAccessDeps = { config: () => AiConfig | Promise<AiConfig>; enabled: () => Promise<boolean> }
export type TeacherAnswerDeps = TeacherAccessDeps & {
  store: TeacherAssistantStore
  today: () => string
  teacherSession: (userId: string, careerId: string) => Promise<AppSession | null>
  gateway: (config: AiConfig) => AiAgentGateway
  appKey: () => string
  now: () => number
  /** The search on the trusted pages for this run; null when the list is empty or the provider has no search. */
  web?: (config: AiConfig) => Promise<WebSearch | null>
  reader?: (config: AiConfig) => Promise<DocumentReader | null>
  optionBank?: (syllabusId: string) => Promise<OptionBankEntry[]>
  warn?: (message: string, context: Record<string, string>) => void
}

export async function assistantSwitchedOn(deps: TeacherAccessDeps): Promise<boolean> {
  return (await deps.enabled()) && assistantAvailable(await deps.config())
}

export function teacherSessionOn(sessions: SessionStore) {
  return async (userId: string, careerId: string): Promise<AppSession | null> => {
    const user = await sessions.findUser(userId)
    if (user === null || !user.active || user.emailVerifiedAt === null) return null
    const eligibleRoles = eligibleAssignments(await sessions.effectiveRoleAssignments(userId))
    const activeRole = eligibleRoles.find((assignment) => assignment.role === ROLE_TEACHER && assignment.careerId === careerId)
    if (activeRole === undefined) return null
    return { user, activeRole, eligibleRoles, session: { id: "", token: "", userId, activeRoleAssignmentId: activeRole.id, cookies: [] } }
  }
}

async function editableSyllabus(message: TeacherMessage, deps: TeacherAnswerDeps): Promise<DraftSyllabus | null> {
  if (!(await assistantSwitchedOn(deps))) return null
  const syllabus = await deps.store.syllabus(message.syllabusId, message.userId)
  if (syllabus === null) return null
  const session = await deps.teacherSession(message.userId, syllabus.careerId)
  return session !== null && mayEdit(session, syllabus, deps.today()) ? syllabus : null
}

const isOpen = (message: TeacherMessage | null): message is TeacherMessage => message !== null && message.role === "asistente" && OPEN_ANSWER_STATES.includes(message.state)

export const failedContent = (error: string): PhpRecord => ({ texto: "", error })

function consumptionOf({ usage, usd, reading, web, gatewayVersion }: Expense): Consumption[] {
  return [
    ...(gatewayVersion === "" ? [] : [{ use: "chat" as const, model: modelId(gatewayVersion), times: 1, usage, usd }]),
    ...(reading.times === 0 ? [] : [{ use: "lectura" as const, model: modelId(reading.model), times: reading.times, usage: reading.usage, usd: reading.usd }]),
    ...(web.times === 0 ? [] : [{ use: "busqueda" as const, model: null, times: web.times, usage: NO_USAGE, usd: web.usd }]),
  ]
}

async function close(messageId: string, deps: Pick<TeacherAnswerDeps, "store" | "now">, errorCode: string, error: string): Promise<void> {
  await deps.store.transaction(async (tx) => {
    const message = await tx.lockMessage(messageId)
    if (!isOpen(message)) return
    await tx.updateAnswer(messageId, { state: "fallido", content: failedContent(error), sentFields: [], errorCode, completedAt: deps.now() })
  })
}

async function complete(messageId: string, outcome: TeacherOutcome, deps: TeacherAnswerDeps): Promise<void> {
  await deps.store.transaction(async (tx) => {
    const message = await tx.lockMessage(messageId)
    if (!isOpen(message)) return
    const completed = outcome.status === "completado"
    await tx.updateAnswer(messageId, {
      state: outcome.status,
      content: {
        ...(completed ? { texto: outcome.message } : { texto: "", error: outcome.message }),
        ...(completed && outcome.sources.length > 0 ? { fuentes: outcome.sources } : {}),
        ...(completed && outcome.notes.length > 0 ? { lecturas: outcome.notes } : {}),
        traza: outcome.trace,
        pasos: outcome.steps,
      },
      sentFields: outcome.sentFields,
      errorCode: outcome.errorCode,
      completedAt: deps.now(),
    })
  })
}

/** Apart from the answer: what was paid is noted even if the answer was closed meanwhile, and failing to note it never loses the answer. */
async function saveConsumption(messageId: string, earlier: Consumption[], expense: Expense, { store, warn = console.warn }: Pick<TeacherAnswerDeps, "store" | "warn">): Promise<void> {
  try {
    await store.transaction((tx) => tx.saveConsumption(messageId, addedConsumption(earlier, consumptionOf(expense))))
  } catch (error) {
    warn("No se pudo guardar lo que costó una respuesta del asistente.", { mensaje_ia_id: messageId, error: error instanceof Error ? error.message : String(error) })
  }
}

async function saveProgress(messageId: string, trace: TraceStep[], deps: Pick<TeacherAnswerDeps, "store">): Promise<void> {
  await deps.store.transaction(async (tx) => {
    const message = await tx.lockMessage(messageId)
    if (!isOpen(message)) return
    await tx.updateAnswer(messageId, { state: "en_ejecucion", content: { ...message.content, progreso: trace }, sentFields: [], errorCode: null, completedAt: null })
  })
}

export async function answerTeacherAssistant(messageId: string, deps: TeacherAnswerDeps): Promise<void> {
  const message = await deps.store.transaction(async (tx) => {
    const locked = await tx.lockMessage(messageId)
    if (!isOpen(locked)) return null
    await tx.updateAnswer(messageId, { state: "en_ejecucion", content: locked.content, sentFields: [], errorCode: null, completedAt: null })
    return locked
  })
  if (message === null) return
  const syllabus = await editableSyllabus(message, deps)
  if (syllabus === null) return close(messageId, deps, NOT_ALLOWED, TEACHER_NOT_ALLOWED)
  const question = message.replyTo === null ? null : await deps.store.message(message.replyTo)
  const snapshot = await readAssistantSnapshot(deps.store.reading, syllabus, (await deps.optionBank?.(syllabus.id)) ?? [])
  if (question === null || question.syllabusId !== message.syllabusId || question.userId !== message.userId || snapshot === null) {
    return close(messageId, deps, JOB_FAILED, TEACHER_UNAVAILABLE)
  }
  const config = await deps.config()
  const earlier = await deps.store.consumption(messageId)
  const outcome = await runTeacherAssistant(
    {
      gateway: deps.gateway(config),
      config,
      now: () => deps.now() * 1000,
      permitted: async () => (await editableSyllabus(message, deps)) !== null,
      web: (await deps.web?.(config)) ?? null,
      reader: snapshot.documents === null ? null : ((await deps.reader?.(config)) ?? null),
      progress: async (trace, expense) => {
        await saveConsumption(messageId, earlier, expense, deps)
        await saveProgress(messageId, trace, deps)
      },
    },
    snapshot,
    String(question.content.texto ?? ""),
    await deps.store.earlierTurns(question, HISTORY_TURNS),
    userTag(message.userId, deps.appKey(), PSEUDONYM_PREFIX),
  )
  await saveConsumption(messageId, earlier, outcome, deps)
  await complete(messageId, outcome, deps)
}

export function failTeacherAssistant(messageId: string, deps: Pick<TeacherAnswerDeps, "store" | "now">): Promise<void> {
  return close(messageId, deps, JOB_FAILED, TEACHER_UNAVAILABLE)
}
