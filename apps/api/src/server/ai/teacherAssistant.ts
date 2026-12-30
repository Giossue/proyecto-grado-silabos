import { ANSWER, NOT_ALLOWED, STEP_LIMIT, TEACHER_NOT_ALLOWED, TIME_LIMIT, TOO_MANY_ERRORS } from "./assistantShared"
import type { AiConfig } from "./config"
import { addedUsage, costOf, NO_USAGE, WEB_REQUEST_USD } from "./cost"
import type { DocumentReader } from "./documentReader"
import {
  AiContractException,
  AiGatewayUnavailable,
  AiProviderError,
  BUSY,
  INVALID_KEY,
  NO_BALANCE,
  REJECTED,
  UNAVAILABLE,
  type AiAgentGateway,
  type AiAgentStep,
  type AiMessage,
  type AiToolCall,
  type AiUsage,
} from "./gateway"
import { phpJson, strLimit, strRandom } from "./php"
import { sendable, type AssistantSnapshot, type ReadableField } from "./teacherContext"
import { teacherSystemPrompt } from "./teacherPrompt"
import { MESSAGE_CHARACTERS, runTeacherTool, teacherToolsFor, type DocumentNote, type TeacherToolSession } from "./teacherTools"
import type { WebSearch, WebSource } from "./webSearch"

export const TEACHER_UNAVAILABLE = "No estoy disponible por ahora. Puedes seguir editando tu sílabo."

const RETRY = "No pude completar el pedido. Intenta explicarlo de otra forma."
const HISTORY_QUESTION = 4000
const NOTE_CHARACTERS = 3000
const DETAIL_CHARACTERS = 150

const MESSAGES: Record<string, string> = {
  [NO_BALANCE]: TEACHER_UNAVAILABLE,
  [INVALID_KEY]: TEACHER_UNAVAILABLE,
  [UNAVAILABLE]: TEACHER_UNAVAILABLE,
  [BUSY]: "Ahora estoy ocupado. Inténtalo en unos minutos.",
  [REJECTED]: "No pude procesar el pedido. Inténtalo de nuevo.",
  [STEP_LIMIT]: RETRY,
  [TIME_LIMIT]: RETRY,
  [TOO_MANY_ERRORS]: RETRY,
  [NOT_ALLOWED]: TEACHER_NOT_ALLOWED,
}

/** `sources` are the numbered pages of the earlier answer, so its «[n]» keep their meaning. */
export type HistoryTurn = { question: string; answer: string; sentFields: string[]; sources?: Pick<WebSource, "n" | "url">[]; notes?: DocumentNote[] }

export type TraceStep = { paso: number; funcion: string; resultado: string; detalle?: string[] }

export type Expense = { usage: AiUsage; usd: number; reading: { times: number; model: string; usage: AiUsage; usd: number }; web: { times: number; usd: number }; gatewayVersion: string }

export type TeacherOutcome = Expense & {
  status: "completado" | "fallido"
  message: string
  errorCode: string | null
  sentFields: string[]
  sources: WebSource[]
  notes: DocumentNote[]
  trace: TraceStep[]
  steps: number
}

/** `web` searches the trusted pages; null (or absent) when the list is empty or there is no provider. */
export type TeacherAssistantDeps = {
  gateway: AiAgentGateway
  config: AiConfig
  permitted?: () => Promise<boolean>
  now?: () => number
  randomId?: () => string
  web?: WebSearch | null
  reader?: DocumentReader | null
  progress?: (trace: TraceStep[], expense: Expense) => Promise<void>
}

export function teacherHistory(turns: HistoryTurn[], snapshot: AssistantSnapshot): HistoryTurn[] {
  const readable = new Set(snapshot.fields.map((item) => item.field.id))
  return turns.filter((turn) => turn.sentFields.every((id) => readable.has(id)))
}

const sourcesLine = (sources: HistoryTurn["sources"] = []): string =>
  sources.length === 0 ? "" : `\n\nFuentes: ${sources.map((source) => `[${source.n}] ${source.url}`).join(" · ")}`

function notesLine(notes: DocumentNote[] = [], { documents }: AssistantSnapshot): string {
  const current = new Set((documents?.list ?? []).map(({ fileId }) => fileId))
  const valid = notes.filter(({ documentos }) => documentos.every(({ archivo }) => current.has(archivo)))
  if (valid.length === 0) return ""
  return `\n\nLo que ya leyó en los documentos:\n${valid.map(({ documentos, respuesta }) => `- ${documentos.map(({ titulo }) => titulo).join(", ")}: ${strLimit(respuesta, NOTE_CHARACTERS)}`).join("\n")}`
}

function historyMessages(turns: HistoryTurn[], snapshot: AssistantSnapshot): AiMessage[] {
  const safe = (text: string, limit: number, after = "") => sendable(strLimit(text, limit) + after, snapshot.template.definition)
  return turns.flatMap((turn) => [
    { role: "user", content: safe(turn.question, HISTORY_QUESTION) },
    { role: "assistant", content: safe(turn.answer, MESSAGE_CHARACTERS, sourcesLine(turn.sources) + notesLine(turn.notes, snapshot)) },
  ])
}

/** What the model cannot see by itself: which step it is on and how long is left, so it can pace its reading and answer in time. */
function clockNote(step: number, steps: number, secondsLeft: number): string {
  const left = `Quedan unos ${Math.max(0, Math.round(secondsLeft))} s.`
  return step === steps ? `Paso ${step} de ${steps}, el último: responde ahora con lo que tengas. ${left}` : `Paso ${step} de ${steps}. ${left}`
}

const inline = (text: string) => text.replace(/\s+/gu, " ").trim()

const counted = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`

function notesOf(item: ReadableField): string {
  const notes = [
    ...(item.empty ? ["falta llenarlo"] : []),
    ...(item.locked ? ["su sección aún está cerrada"] : []),
    ...(item.missed.length > 0 ? [`totales sin cumplir, «Enviar» lo rechaza: ${item.missed.join(", ")}`] : []),
    ...(item.options.length > 0 ? ["tiene opciones de Coordinación"] : []),
    ...(item.corrections.length > 0 ? [`tiene ${counted(item.corrections.length, "corrección pedida", "correcciones pedidas")}`] : []),
    ...(item.help === null ? [] : [`ayuda: ${inline(item.help)}`]),
  ]
  return notes.length === 0 ? "" : `\n  ${notes.join(" · ")}`
}

function correctionLines({ returned, fields }: AssistantSnapshot): string {
  if (returned === null) return ""
  const readable = fields.some(({ corrections }) => corrections.length > 0)
  const lines = [
    `Correcciones pedidas: ${returned.by} devolvió el sílabo para que el docente lo corrija.${readable ? " Lea con leer_campos los campos que tienen correcciones pedidas." : ""}`,
    ...(returned.note === null ? [] : [`Comentario general: ${returned.note}`]),
    ...(returned.unseen === 0 ? [] : [`Hay ${counted(returned.unseen, "corrección", "correcciones")} en campos que no puede ver: dígale al docente que ${returned.unseen === 1 ? "la" : "las"} revise en su pantalla.`]),
  ]
  return `${lines.join("\n")}\n\n`
}

function opening(snapshot: AssistantSnapshot, request: string, web: WebSearch | null, reader: DocumentReader | null): string {
  const fields = snapshot.fields.map((item) => `- ${item.field.key} | ${inline(item.sectionTitle)} | ${inline(item.label)}${notesOf(item)}`)
  const catalog =
    fields.length === 0
      ? "No hay campos del sílabo que pueda leer."
      : `Campos del sílabo que puede leer con leer_campos (clave | sección | nombre, y debajo las notas del campo):\n${fields.join("\n")}`
  const order =
    snapshot.firstIncomplete === null
      ? `Todos los campos obligatorios tienen texto${snapshot.fields.some(({ missed }) => missed.length > 0) ? ", pero hay totales sin cumplir y «Enviar» rechaza el sílabo" : ""}.`
      : `El formulario se llena en orden: están abiertas todas las secciones hasta «${inline(snapshot.firstIncomplete)}», la primera incompleta. Solo las que vienen después están cerradas hasta completarla.`
  const definition = snapshot.template.definition
  const documents =
    snapshot.documents === null || reader === null
      ? ""
      : `Documentos de apoyo de la carrera (número. título: de qué trata). Vea qué traen con ver_indice_documentos y léalos con leer_documento:\n${snapshot.documents.list.map((document, index) => `${index + 1}. ${inline(sendable(document.title, definition))}${document.topic === "" ? "" : `: ${inline(sendable(document.topic, definition))}`}`).join("\n")}\n\n`
  const pages = web === null ? "" : `Páginas confiables donde puede buscar con buscar_en_sitios_confiables:\n${web.sites.map((site) => `- ${site}`).join("\n")}\n\n`
  return `Datos de la asignatura:\n${JSON.stringify(snapshot.subject)}\n\n${catalog}\n\n${order}\n\n${correctionLines(snapshot)}${documents}${pages}Pedido del docente:\n${sendable(request.trim(), snapshot.template.definition)}`
}

export async function runTeacherAssistant(
  deps: TeacherAssistantDeps,
  snapshot: AssistantSnapshot,
  request: string,
  history: HistoryTurn[],
  tag: string,
): Promise<TeacherOutcome> {
  const now = () => (deps.now ?? Date.now)()
  const turns = teacherHistory(history, snapshot)
  const web = deps.web ?? null
  const reader = deps.reader ?? null
  const deadline = now() + deps.config.maxSeconds * 1000
  const expense: Expense = { usage: NO_USAGE, usd: 0, reading: { times: 0, model: "", usage: NO_USAGE, usd: 0 }, web: { times: 0, usd: 0 }, gatewayVersion: "" }
  let readings = 0
  const session: TeacherToolSession = {
    snapshot,
    read: new Set(),
    web,
    reader,
    secondsLeft: () => (deadline - now()) / 1000,
    sources: [],
    notes: [],
    spent: (model, usage, onlyCheck) => {
      if (!onlyCheck) readings++
      expense.reading = { times: Math.max(1, readings), model, usage: addedUsage(expense.reading.usage, usage), usd: expense.reading.usd + costOf(model, usage, now()) }
    },
    paidWeb: (requests) => {
      expense.web = { times: expense.web.times + requests, usd: expense.web.usd + requests * WEB_REQUEST_USD }
    },
  }
  const messages: AiMessage[] = [...historyMessages(turns, snapshot), { role: "user", content: opening(snapshot, request, web, reader) }]
  const tools = teacherToolsFor(session).map((tool) => tool.spec)
  // In the last step only the answer is offered, so a long search ends with what was found instead of failing.
  const lastTools = tools.filter((tool) => tool.name === ANSWER)
  const trace: TraceStep[] = []
  let errors = 0

  const outcome = (status: TeacherOutcome["status"], message: string, errorCode: string | null, steps: number): TeacherOutcome => ({
    status,
    message,
    errorCode,
    sentFields: [...new Set([...turns.flatMap((turn) => turn.sentFields), ...session.read])],
    sources: session.sources.map((source) => ({ ...source })),
    notes: session.notes,
    trace,
    steps,
    ...expense,
  })
  const charge = (version: string, usage: AiUsage): void => {
    expense.gatewayVersion = version
    expense.usage = addedUsage(expense.usage, usage)
    expense.usd += costOf(deps.config.model, usage, now())
  }
  const failed = (code: string, steps: number) => outcome("fallido", MESSAGES[code] ?? TEACHER_UNAVAILABLE, code, steps)
  const record = (paso: number, funcion: string, ok: boolean, detail: string[] = []) =>
    trace.push({ paso, funcion: strLimit(funcion, 60), resultado: ok ? "ok" : "error", ...(detail.length === 0 ? {} : { detalle: detail.map((text) => strLimit(text, DETAIL_CHARACTERS)) }) })

  const implicit = (answer: AiAgentStep): AiToolCall => {
    const args = { mensaje: answer.content ?? "" }
    return { id: `implicita-${(deps.randomId ?? (() => strRandom(8)))()}`, name: ANSWER, arguments: args, rawArguments: phpJson(args, { unicode: true }) }
  }

  for (let step = 1; step <= deps.config.maxSteps; step++) {
    if (now() > deadline) return failed(TIME_LIMIT, step - 1)
    if (deps.permitted !== undefined && !(await deps.permitted())) return failed(NOT_ALLOWED, step - 1)
    let answer: AiAgentStep
    try {
      answer = await deps.gateway.step({ system: teacherSystemPrompt(snapshot.instructions), messages: step === 1 ? [...messages] : [...messages, { role: "user", content: clockNote(step, deps.config.maxSteps, (deadline - now()) / 1000) }], tools: step === deps.config.maxSteps ? lastTools : tools, userTag: tag })
    } catch (error) {
      if (error instanceof AiContractException) {
        if (error.usage !== null) charge(deps.gateway.version(), error.usage)
        record(step, "(respuesta inválida)", false)
        if (++errors > deps.config.maxConsecutiveErrors) return failed(TOO_MANY_ERRORS, step)
        continue
      }
      if (error instanceof AiProviderError) return failed(error.reason, step)
      if (error instanceof AiGatewayUnavailable) return failed(UNAVAILABLE, step)
      throw error
    }
    charge(answer.gatewayVersion, answer.usage)
    const calls = answer.toolCalls.length > 0 ? answer.toolCalls : [implicit(answer)]
    messages.push({ role: "assistant", content: answer.content, tool_calls: calls, ...(answer.reasoning == null ? {} : { reasoning_content: answer.reasoning }) })
    let reply: string | null = null
    let wrong = false
    for (const call of calls) {
      const result = await runTeacherTool(call, session)
      record(step, call.name, !result.failed, result.detail)
      messages.push({ role: "tool", tool_call_id: call.id, content: result.content })
      wrong = wrong || result.failed
      reply ??= result.terminal === null ? null : result.message
    }
    if (reply !== null) return outcome("completado", reply, null, step)
    await deps.progress?.([...trace], { ...expense })
    errors = wrong ? errors + 1 : 0
    if (errors > deps.config.maxConsecutiveErrors) return failed(TOO_MANY_ERRORS, step)
  }
  return failed(STEP_LIMIT, deps.config.maxSteps)
}
