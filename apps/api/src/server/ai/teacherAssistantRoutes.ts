import { teacherAssistantRequestSchema } from "@silabos/shared/schemas/syllabus"
import { isUuid } from "../academic/structure"
import type { AppSession, BridgeDeps } from "../auth/types"
import type { PrismaService } from "../../prisma/prisma.service"
import { uuid7 } from "../http/uuid7"
import { teacherAssistantEnabledOn } from "../operations/systemSettings"
import { assistantConfigOn } from "./assistantProvider"
import { dispatchTeacherAssistantAnswer } from "./teacherAnswerJobDefinition"
import { createTeacherAssistantStore } from "./teacherAssistantStore"
import { toRuntime } from "../configuration/templateDraft"
import { phpString, phpTrim, record, type PhpRecord } from "../configuration/phpValues"
import { HttpFailure } from "../http/failures"
import { requestInput, type PhpArray } from "../http/input"
import { MODELS } from "../http/models"
import { apiJson, forbidden, jsonError, validationError } from "../http/responses"
import { modelNotFound } from "../http/router"
import { validateSchema } from "../http/schemaValidation"
import { institutionToday, systemNow } from "../shared/clock"
import { requireBound, type Binder } from "../syllabus/boundSession"
import type { DraftSyllabus } from "../syllabus/draftField"
import { mayEdit } from "../syllabus/policy"
import { assistantSwitchedOn, failedContent, failTeacherAssistant, type TeacherAccessDeps } from "./teacherAnswerJob"
import { TEACHER_UNAVAILABLE } from "./teacherAssistant"
import { answerText, OPEN_ANSWER_STATES, sourcesOf, type TeacherAssistantStore, type TeacherAssistantTx, type TeacherMessage } from "./teacherAssistantStore"

export const STALE_ANSWER_SECONDS = 900
export const ASSISTANT_OFF = "No estoy disponible por ahora."
export const REQUEST_OPEN = "Espera a que termine la respuesta anterior."
export const NEW_CHAT_STARTED = "Nuevo chat iniciado."

const CONVERSATION_MESSAGES = 100

export type TeacherAssistantRouteDeps = TeacherAccessDeps & {
  bridge: BridgeDeps
  store: TeacherAssistantStore
  today: () => string
  now: () => number
  newQuestionId: () => string
  newAnswerId: () => string
  dispatchAnswer: (messageId: string) => Promise<unknown>
}

export function defaultTeacherAssistantRouteDeps(prisma: PrismaService, bridge: BridgeDeps): TeacherAssistantRouteDeps {
  return {
    bridge,
    store: createTeacherAssistantStore(prisma),
    config: () => assistantConfigOn(prisma),
    enabled: () => teacherAssistantEnabledOn(prisma),
    today: institutionToday,
    now: systemNow,
    newQuestionId: uuid7,
    newAnswerId: uuid7,
    dispatchAnswer: dispatchTeacherAssistantAnswer,
  }
}

export type TeacherAssistantBound = { session: AppSession; syllabus: DraftSyllabus }

class Rejected extends Error {
  constructor(readonly response: Response) {
    super("rejected")
  }
}

function reject(response: Response): never {
  throw new Rejected(response)
}

const refuse = (attribute: string, message: string): never => reject(validationError({ [attribute]: [message] }))

async function settled(work: () => Promise<Response>): Promise<Response> {
  try {
    return await work()
  } catch (error) {
    if (error instanceof Rejected || error instanceof HttpFailure) return error.response
    throw error
  }
}

export function teacherAssistantBinder(syllabusId: string, deps: Pick<TeacherAssistantRouteDeps, "store">): Binder<DraftSyllabus> {
  return async (user) => (isUuid(syllabusId) ? await deps.store.syllabus(syllabusId, user.id) : null) ?? modelNotFound(MODELS.syllabus, syllabusId)
}

async function allowed(auth: TeacherAssistantBound, deps: TeacherAssistantRouteDeps): Promise<void> {
  if (!mayEdit(auth.session, auth.syllabus, deps.today())) reject(forbidden())
  if (!(await assistantSwitchedOn(deps))) refuse("assistant", ASSISTANT_OFF)
}

const isOpen = (message: TeacherMessage) => message.role === "asistente" && OPEN_ANSWER_STATES.includes(message.state)
const isStale = (message: TeacherMessage, now: number) => now - message.createdAt > STALE_ANSWER_SECONDS
/** Refuses while an answer is being prepared; an answer abandoned for too long is closed as failed so the teacher can go on. */
async function giveUpStaleAnswer(tx: TeacherAssistantTx, auth: TeacherAssistantBound, deps: TeacherAssistantRouteDeps, attribute: string): Promise<void> {
  const open = await tx.openAnswer(auth.syllabus.id, auth.session.user.id)
  if (open === null) return
  if (!isStale(open, deps.now())) refuse(attribute, REQUEST_OPEN)
  await tx.updateAnswer(open.id, { state: "fallido", content: failedContent(TEACHER_UNAVAILABLE), sentFields: [], errorCode: "asistente_fallido", completedAt: deps.now() })
}

const STEP_TOOLS = ["leer_campos", "leer_malla", "ver_indice_documentos", "leer_documento", "buscar_en_sitios_confiables", "leer_sitio_web"]
const EARLIER_TOOLS = ["ver_fichas", "ver_tablas", "leer_documentos", "buscar_en_internet", "leer_pagina"]

const texts = (value: unknown): string[] => (Array.isArray(value) ? value.filter((text): text is string => typeof text === "string") : [])

export type AnswerStep = { tool: string; ok: boolean; detail: string[] }

function stepsOf(message: TeacherMessage): AnswerStep[] {
  const stored = isOpen(message) ? message.content.progreso : message.content.traza
  const entries = (Array.isArray(stored) ? stored : []).map(record)
  const used = [...new Set(entries.map(({ funcion }) => funcion))].filter((tool): tool is string => typeof tool === "string" && [...STEP_TOOLS, ...EARLIER_TOOLS].includes(tool))
  return used.map((tool) => {
    const calls = entries.filter(({ funcion }) => funcion === tool)
    const done = calls.filter(({ resultado }) => resultado === "ok")
    return { tool, ok: done.length > 0, detail: [...new Set((done.length > 0 ? done : calls).flatMap(({ detalle }) => texts(detalle)))] }
  })
}

const isoDate = (seconds: number) => `${new Date(seconds * 1000).toISOString().slice(0, 19)}+00:00`

export function messageView(message: TeacherMessage, now: number): PhpRecord {
  const abandoned = isOpen(message) && isStale(message, now)
  return {
    id: message.id,
    role: message.role,
    status: abandoned ? "fallido" : message.state,
    content: answerText(message),
    error: abandoned ? TEACHER_UNAVAILABLE : (message.content.error ?? null),
    created_at: isoDate(message.createdAt),
    sources: sourcesOf(message).map((source) => ({ n: source.n, title: source.titulo, url: source.url, site: source.sitio, summary: source.resumen })),
    steps: abandoned ? [] : stepsOf(message),
  }
}

export function showTeacherAssistantFor(auth: TeacherAssistantBound, deps: TeacherAssistantRouteDeps): Promise<Response> {
  return settled(async () => {
    if (!mayEdit(auth.session, auth.syllabus, deps.today())) reject(forbidden())
    if (!(await assistantSwitchedOn(deps))) return apiJson({ available: false })
    const messages = await deps.store.conversation(auth.syllabus.id, auth.session.user.id, CONVERSATION_MESSAGES)
    const now = deps.now()
    return apiJson({
      available: true,
      busy: messages.some((message) => isOpen(message) && !isStale(message, now)),
      messages: messages.map((message) => messageView(message, now)),
    })
  })
}

export function sendTeacherAssistantMessageFor(request: Request, auth: TeacherAssistantBound, deps: TeacherAssistantRouteDeps): Promise<Response> {
  return settled(async () => {
    await allowed(auth, deps)
    const input = toRuntime(await requestInput(request)) as PhpArray
    const { errors } = await validateSchema(teacherAssistantRequestSchema((await deps.config()).chatMessageCharacters), input)
    if (errors !== null) return validationError(errors)
    const text = phpTrim(phpString(input.message))
    const key = phpString(input.idempotency_key).toLowerCase()
    const { id: syllabusId } = auth.syllabus
    const userId = auth.session.user.id
    const registered = await deps.store.transaction(async (tx) => {
      await tx.lockConversation(syllabusId, userId)
      const repeated = await tx.answerByKey(syllabusId, userId, key)
      if (repeated !== null) return { answerId: repeated, created: false }
      await giveUpStaleAnswer(tx, auth, deps, "busy")
      const questionId = deps.newQuestionId()
      const answerId = deps.newAnswerId()
      await tx.insertMessage({ id: questionId, syllabusId, userId, role: "usuario", state: "completado", replyTo: null, content: { texto: text }, key })
      await tx.insertMessage({ id: answerId, syllabusId, userId, role: "asistente", state: "pendiente", replyTo: questionId, content: { texto: "" }, key: null })
      return { answerId, created: true }
    })
    if (registered.created) {
      try {
        await deps.dispatchAnswer(registered.answerId)
      } catch (error) {
        console.error(`Teacher assistant answer could not be queued: ${error instanceof Error ? error.name : "unknown error"}`)
        await failTeacherAssistant(registered.answerId, deps)
        return jsonError(503, TEACHER_UNAVAILABLE)
      }
    }
    return apiJson({ message: "El pedido quedó registrado.", assistant_message_id: registered.answerId }, 202)
  })
}

export function startNewTeacherAssistantChatFor(auth: TeacherAssistantBound, deps: TeacherAssistantRouteDeps): Promise<Response> {
  return settled(async () => {
    await allowed(auth, deps)
    const { id: syllabusId } = auth.syllabus
    const userId = auth.session.user.id
    await deps.store.transaction(async (tx) => {
      await tx.lockConversation(syllabusId, userId)
      await giveUpStaleAnswer(tx, auth, deps, "chat")
      await tx.closeConversation(syllabusId, userId, deps.now())
    })
    return apiJson({ message: NEW_CHAT_STARTED })
  })
}

type Handler = (auth: TeacherAssistantBound) => Promise<Response>

async function bound(request: Request, syllabusId: string, deps: TeacherAssistantRouteDeps, handler: Handler): Promise<Response> {
  const result = await requireBound(request.clone(), teacherAssistantBinder(syllabusId, deps), deps.bridge)
  return result instanceof Response ? result : handler({ session: result.session, syllabus: result.bound })
}

export function showTeacherAssistant(request: Request, syllabusId: string, deps: TeacherAssistantRouteDeps): Promise<Response> {
  return bound(request, syllabusId, deps, (auth) => showTeacherAssistantFor(auth, deps))
}

export function sendTeacherAssistantMessage(request: Request, syllabusId: string, deps: TeacherAssistantRouteDeps): Promise<Response> {
  return bound(request, syllabusId, deps, (auth) => sendTeacherAssistantMessageFor(request, auth, deps))
}

export function startNewTeacherAssistantChat(request: Request, syllabusId: string, deps: TeacherAssistantRouteDeps): Promise<Response> {
  return bound(request, syllabusId, deps, (auth) => startNewTeacherAssistantChatFor(auth, deps))
}
