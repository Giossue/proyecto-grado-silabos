import type { PrismaService } from "../../prisma/prisma.service"
import { defaultBridgeDeps, requireSession } from "../auth/requireSession"
import type { BridgeDeps, AppSession } from "../auth/types"
import { isUuid } from "../academic/structure"
import { requestInput, type PhpArray, type PhpValue } from "../http/input"
import { forbidden, apiJson, validationError } from "../http/responses"
import { deadlineExtensionSchema, redoConfirmationSchema } from "@silabos/shared/schemas/syllabus"
import { validateSchema } from "../http/schemaValidation"
import { notificationDate, storeInternalNotifications, type NotificationScope } from "../notifications/store"
import { PROCESS_TITLE } from "../notifications/workflowMessages"
import { timestampMs } from "./convocationWrites"
import { hasRole, ROLE_ADMINISTRATOR } from "./policy"
import { display, processDay, processInstant, STARTED_SYLLABI, TEMPLATE_WITHOUT_DOCUMENT, type ProcessRow } from "./processes"
import { createProcessWriteDeps } from "./processWriteStore"
import { deadlineBlockReason } from "./finalizedChangeNotice"
import { requestBoolean } from "./inProgressWorkHelpers"
import type { ReopenPlan, TemplateChange, TemplatePlan } from "./reopenCatchUp"
import type { DraftImpact } from "./templateImpact"
import { Missing, Rejected, settle } from "./reviewDecisions"
import { modelNotFound } from "../http/router"
import { MODELS } from "../http/models"

export type LockedSyllabusProcess = {
  id: string
  state: string
  periodId: string
  period: string
  dueAt: number
  extensions: number
  periodEndsOn: string
  finalized: boolean
}


export interface ProcessWriteTx {
  notifications: NotificationScope
  lockProcess(id: string): Promise<LockedSyllabusProcess | null>
  lockConvocations(processId: string): Promise<string[]>
  lockSyllabi(convocationIds: string[]): Promise<string[]>
  /** Los que ya tienen trabajo, también el que quedó guardado al cambiar de docente. */
  startedSyllabi(convocationIds: string[]): Promise<number>
  teachersForProcess(processId: string): Promise<string[]>
  coordinatorsForProcess(processId: string): Promise<string[]>
  librarians(): Promise<string[]>
  purge(syllabusIds: string[]): Promise<void>
  deleteProcess(processId: string, convocationIds: string[]): Promise<void>
  templateProblem(errorKey: string): Promise<string | null>
  templateHasDocument(): Promise<boolean>
  lockOtherProcesses(processId: string): Promise<void>
  anotherInProgress(processId: string): Promise<boolean>
  templateChange(processId: string, reference: "pause" | "reopen"): Promise<TemplateChange | null>
  templateImpact(processId: string, convocationIds: string[] | null, restarting?: string[]): Promise<TemplatePlan>
  adaptToTemplate(processId: string, plan: TemplatePlan, change: TemplateChange): Promise<void>
  convocationsToReopen(processId: string): Promise<string[]>
  reopenPlan(convocationIds: string[], processId: string, finalized: boolean): Promise<ReopenPlan>
  reopen(processId: string): Promise<string[]>
  applyPlan(plan: ReopenPlan, convocationIds: string[]): Promise<void>
  generateReopened(convocationIds: string[]): Promise<void>
  generateMissing(processId: string): Promise<void>
  updateState(processId: string, state: string): Promise<void>
  /** Desde ahora se responde con el formulario vigente de la plantilla. */
  adoptForm(processId: string): Promise<void>
  /** Antes de tocar nada, lo escrito en esos paralelos queda a nombre de su autor. */
  keepWork(parallelIds: string[]): Promise<void>
  extendDeadline(processId: string, dueAt: string, extension: number): Promise<void>
  teachersWithPendingWork(processId: string): Promise<string[]>
}

export type ProcessWriteDeps = {
  bridge: BridgeDeps
  find(id: string): Promise<ProcessRow | null>
  now: () => number
  nowMs: () => number
  transaction<T>(work: (tx: ProcessWriteTx) => Promise<T>): Promise<T>
}

export function defaultProcessWriteDeps(prisma: PrismaService): ProcessWriteDeps {
  return { bridge: defaultBridgeDeps(), ...createProcessWriteDeps(prisma) }
}

const WRONG_STATE = "El proceso no está en un estado que admita esta acción."
const TEMPLATE_APPLIED = "Confirme para aplicarla a los sílabos afectados: pierden las respuestas que el formulario nuevo ya no acepta y los enviados o aprobados vuelven a borrador con su historial."
const PAUSE_TEMPLATE_CHANGED = `La plantilla cambió durante la pausa. ${TEMPLATE_APPLIED}`
const CLOSED_TEMPLATE_CHANGED = `La plantilla cambió después de finalizar. ${TEMPLATE_APPLIED}`
const PENDING_CHANGES =
  "Hubo cambios mientras el proceso de sílabos estuvo finalizado. Confirme para aplicarlos: hay sílabos que volverán a borrador, empezarán de cero o se eliminarán sin haberse iniciado."

function reject(errors: Record<string, string[]>): never {
  throw new Rejected(validationError(errors))
}

async function bindProcess(request: Request, id: string, deps: ProcessWriteDeps): Promise<{ session: AppSession; process: ProcessRow } | Response> {
  let process: ProcessRow | null = null
  const session = await requireSession(
    request,
    {
      verified: true,
      activeRole: "required",
      afterAuthentication: async () => {
        process = isUuid(id) ? await deps.find(id) : null
        return process === null ? modelNotFound(MODELS.process, id) : null
      },
    },
    deps.bridge,
  )
  if (session instanceof Response) return session
  if (process === null) return modelNotFound(MODELS.process, id)
  return { session, process }
}

export async function deleteProcess(request: Request, id: string, deps: ProcessWriteDeps): Promise<Response> {
  const original = request.clone()
  const bound = await bindProcess(request, id, deps)
  if (bound instanceof Response) return bound
  return deleteBoundProcess(original, bound.session, bound.process, deps)
}

export async function deleteBoundProcess(original: Request, session: AppSession, process: ProcessRow, deps: ProcessWriteDeps): Promise<Response> {
  if (!hasRole(session, ROLE_ADMINISTRATOR) || !["en_curso", "pausado"].includes(process.state)) return forbidden()
  return settle(original, deps, async () => {
    await deps.transaction(async (tx) => {
      const locked = await tx.lockProcess(process.id)
      if (locked === null) throw new Missing(MODELS.process, process.id)
      if (locked.state === "cerrado") reject({ process: ["Un proceso de sílabos cerrado no se elimina: queda como historial."] })
      const convocations = await tx.lockConvocations(locked.id)
      const syllabi = await tx.lockSyllabi(convocations)
      if ((await tx.startedSyllabi(convocations)) > 0) reject({ process: [`${STARTED_SYLLABI}.`] })
      const people = [...new Set([...(await tx.teachersForProcess(locked.id)), ...(await tx.coordinatorsForProcess(locked.id)), ...(await tx.librarians())])]
      const recipients = people.filter((person) => person !== session.user.id)
      await tx.purge(syllabi)
      await tx.deleteProcess(locked.id, convocations)
      await storeInternalNotifications(tx.notifications, {
        eventType: "proceso.eliminado",
        deduplicationKey: `proceso.eliminado:${locked.id}`,
        recipientIds: recipients,
        title: PROCESS_TITLE,
        message: `Administración eliminó el proceso ${locked.period} con todos sus sílabos.`,
        resourceType: "periodo_academico",
        resourceId: locked.periodId,
        periodId: locked.periodId,
      })
    })
    return apiJson({ message: "Proceso de sílabos eliminado." })
  })
}

async function notifyProcessResumed(tx: ProcessWriteTx, process: LockedSyllabusProcess, deps: ProcessWriteDeps): Promise<void> {
  const at = timestampMs(deps.nowMs())
  await storeInternalNotifications(tx.notifications, {
    eventType: "convocatoria.reanudada",
    deduplicationKey: `convocatoria.reanudada:${process.id}:${at}`,
    recipientIds: await tx.teachersWithPendingWork(process.id),
    title: PROCESS_TITLE,
    message: "Administración lo reanudó. Ya puede continuar con sus sílabos.",
    resourceType: "proceso_silabos",
    resourceId: process.id,
  })
  const staff = [...new Set([...(await tx.coordinatorsForProcess(process.id)), ...(await tx.librarians())])]
  for (const person of staff) {
    await storeInternalNotifications(tx.notifications, {
      eventType: "proceso.reanudado",
      deduplicationKey: `proceso.reanudado:${process.id}:${person}:${at}`,
      recipientIds: [person],
      title: PROCESS_TITLE,
      message: "Administración lo reanudó. Ya puede continuar con las revisiones.",
      resourceType: "proceso_silabos",
      resourceId: process.id,
    })
  }
}

export async function resumeProcess(request: Request, id: string, deps: ProcessWriteDeps): Promise<Response> {
  const original = request.clone()
  const bound = await bindProcess(original.clone(), id, deps)
  if (bound instanceof Response) return bound
  return resumeBoundProcess(original, bound.session, bound.process, await requestInput(request), deps)
}

export async function resumeBoundProcess(original: Request, session: AppSession, process: ProcessRow, input: PhpArray, deps: ProcessWriteDeps): Promise<Response> {
  if (!hasRole(session, ROLE_ADMINISTRATOR) || process.state !== "pausado") return forbidden()
  const { errors } = await validateSchema(redoConfirmationSchema, input)
  if (errors !== null) return validationError(errors)
  return settle(original, deps, async () => {
    const confirmation = await deps.transaction(async (tx) => {
      const locked = await tx.lockProcess(process.id)
      if (locked === null) throw new Missing(MODELS.process, process.id)
      if (locked.state !== "pausado") reject({ process: [WRONG_STATE] })
      const problem = await tx.templateProblem("process")
      if (problem !== null) reject({ process: [problem] })
      if (!(await tx.templateHasDocument())) reject({ process: [TEMPLATE_WITHOUT_DOCUMENT] })
      const change = await tx.templateChange(locked.id, "pause")
      if (change !== null) {
        const plan = await tx.templateImpact(locked.id, null)
        if (plan.summary.affected && !requestBoolean(input.confirmar_rehacer)) return plan.summary
        await tx.adaptToTemplate(locked.id, plan, change)
      }
      await tx.adoptForm(locked.id)
      await tx.updateState(locked.id, "en_curso")
      await tx.generateMissing(locked.id)
      await notifyProcessResumed(tx, locked, deps)
      return null
    })
    if (confirmation !== null) return apiJson({ message: PAUSE_TEMPLATE_CHANGED, code: "plantilla_cambiada", impact: confirmation }, 422)
    return apiJson({ message: "Proceso reanudado. Los envíos vuelven a admitirse." })
  })
}

function institutionDayOf(seconds: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: process.env.DISPLAY_TIMEZONE ?? "America/Guayaquil", year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(seconds * 1000),
  )
}

function iso8601(seconds: number): string {
  return `${new Date(seconds * 1000).toISOString().slice(0, 19)}+00:00`
}

type DeadlineConfirmation = { code: "plantilla_cambiada"; impact: DraftImpact; pending: Record<string, number> | null } | { code: "cambios_pendientes"; counts: Record<string, number> }

export async function extendProcessDeadline(request: Request, id: string, deps: ProcessWriteDeps): Promise<Response> {
  const original = request.clone()
  const bound = await bindProcess(request, id, deps)
  if (bound instanceof Response) return bound
  return extendBoundProcessDeadline(original, bound.session, bound.process, await requestInput(request), deps)
}

export async function extendBoundProcessDeadline(original: Request, session: AppSession, process: ProcessRow, input: PhpArray, deps: ProcessWriteDeps): Promise<Response> {
  if (!hasRole(session, ROLE_ADMINISTRATOR)) return forbidden()
  input.due_at = processDay(input.due_at, false) as PhpValue
  const { errors } = await validateSchema(deadlineExtensionSchema, input)
  if (errors !== null) return validationError(errors)
  const requested = processInstant(input.due_at)
  const requestedOn = institutionDayOf(requested)
  return settle(original, deps, async () => {
    const outcome = await deps.transaction(async (tx): Promise<DeadlineConfirmation | { reopened: boolean }> => {
      const locked = await tx.lockProcess(process.id)
      if (locked === null) throw new Missing(MODELS.process, process.id)
      const reopening = locked.state === "cerrado"
      if (reopening) await tx.lockOtherProcesses(locked.id)
      const previousOn = institutionDayOf(locked.dueAt)
      const blocked = await deadlineBlockReason({ anotherInProgress: (processId) => tx.anotherInProgress(processId), templateProblem: () => tx.templateProblem("process") }, locked, deps.now())
      if (blocked !== null) reject({ process: [blocked] })
      if (requestedOn < institutionDayOf(deps.now())) reject({ due_at: ["La nueva fecha ya pasó."] })
      if (requestedOn <= previousOn) reject({ due_at: [`La nueva fecha debe ser posterior a la vigente, que es el ${display(previousOn)}.`] })
      if (requestedOn > locked.periodEndsOn) reject({ due_at: [`La nueva fecha no puede pasar del último día de clases (${display(locked.periodEndsOn)}).`] })
      let change: TemplateChange | null = null
      let templatePlan: TemplatePlan | null = null
      let reopened: string[] = []
      let convocationIds: string[] = []
      let plan: ReopenPlan | null = null
      if (reopening) {
        const problem = await tx.templateProblem("process")
        if (problem !== null) reject({ process: [problem] })
        if (!(await tx.templateHasDocument())) reject({ process: [TEMPLATE_WITHOUT_DOCUMENT] })
        change = await tx.templateChange(locked.id, "reopen")
        convocationIds = await tx.convocationsToReopen(locked.id)
        plan = await tx.reopenPlan(convocationIds, locked.id, locked.finalized)
        const pending = Object.values(plan.counts).reduce((sum, value) => sum + value, 0) > 0 ? plan.counts : null
        if (change !== null) {
          templatePlan = await tx.templateImpact(locked.id, convocationIds, plan.restarted)
          if (templatePlan.summary.affected && !requestBoolean(input.confirmar_rehacer)) return { code: "plantilla_cambiada", impact: templatePlan.summary, pending }
        }
        if (pending !== null && !requestBoolean(input.confirmar_cambios)) return { code: "cambios_pendientes", counts: pending }
        reopened = await tx.reopen(locked.id)
      }
      const extension = locked.extensions + 1
      await tx.extendDeadline(locked.id, iso8601(requested), extension)
      if (plan !== null) await tx.keepWork(plan.teachers.map(({ parallelId }) => parallelId))
      if (change !== null && templatePlan !== null) await tx.adaptToTemplate(locked.id, templatePlan, change)
      if (reopening) await tx.adoptForm(locked.id)
      if (plan !== null) await tx.applyPlan(plan, convocationIds)
      if (reopened.length > 0) await tx.generateReopened(reopened)
      await storeInternalNotifications(tx.notifications, {
        eventType: "proceso.plazo_extendido",
        deduplicationKey: `proceso.plazo_extendido:${locked.id}:${requested}`,
        recipientIds: await tx.teachersWithPendingWork(locked.id),
        title: PROCESS_TITLE,
        message: `El plazo de entrega se amplió hasta el ${notificationDate(requested)}.`,
        resourceType: "proceso_silabos",
        resourceId: locked.id,
      })
      return { reopened: reopening }
    })
    if ("code" in outcome) {
      if (outcome.code === "cambios_pendientes") return apiJson({ message: PENDING_CHANGES, code: outcome.code, counts: outcome.counts }, 422)
      return apiJson({ message: CLOSED_TEMPLATE_CHANGED, code: outcome.code, impact: outcome.impact, ...(outcome.pending === null ? {} : { pending_counts: outcome.pending }) }, 422)
    }
    return apiJson({ message: outcome.reopened ? "Plazo prorrogado y proceso reabierto." : "Plazo prorrogado para todos los procesos de sílabos." })
  })
}
