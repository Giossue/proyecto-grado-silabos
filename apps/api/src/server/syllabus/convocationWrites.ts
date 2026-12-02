import { notificationDate, storeInternalNotifications, type NotificationScope } from "../notifications/store"
import type { GenerateOptions } from "./inProgressWorkHelpers"

export type LockedConvocation = { id: string; careerId: string; careerLabel: string; state: string; processState: string; dueAt: number }
export type InProgressProcess = { id: string; state: string }

export interface ConvocationWriteTx {
  notifications: NotificationScope
  generateConvocation(convocationId: string, options?: GenerateOptions): Promise<number>
  teacherSyllabusCounts(convocationIds: string[]): Promise<Map<string, number>>
  activeCareerIds(): Promise<string[]>
  careerHasConvocation(careerId: string, processId: string): Promise<boolean>
  createConvocation(careerId: string, processId: string): Promise<string>
  lockConvocation(id: string): Promise<LockedConvocation | null>
  lockInProgressProcess(): Promise<InProgressProcess | null>
}

export const OPENING_GENERATION: GenerateOptions = { completeProfilesOnly: true, skipIncomplete: true, allowEmpty: true }

export async function openCareerConvocation(tx: ConvocationWriteTx, careerId: string, process: InProgressProcess): Promise<string | null> {
  if (await tx.careerHasConvocation(careerId, process.id)) return null
  const convocationId = await tx.createConvocation(careerId, process.id)
  const convocation = await tx.lockConvocation(convocationId)
  if (convocation === null || process.state !== "abierto") return convocationId
  await tx.generateConvocation(convocation.id, OPENING_GENERATION)
  const message = `Se abrió el proceso de sílabos de ${convocation.careerLabel}; la entrega vence el ${notificationDate(convocation.dueAt)}.`
  for (const [teacherId, count] of await tx.teacherSyllabusCounts([convocation.id])) {
    await storeInternalNotifications(tx.notifications, {
      eventType: "convocatoria.abierta",
      deduplicationKey: `convocatoria.abierta:${convocation.id}:${teacherId}`,
      recipientIds: [teacherId],
      title: count === 1 ? "Tiene un sílabo por elaborar" : `Tiene ${count} sílabos por elaborar`,
      message,
      resourceType: "convocatoria",
      resourceId: convocation.id,
    })
  }
  return convocationId
}

export async function openActiveCareers(tx: ConvocationWriteTx, process: InProgressProcess): Promise<string[]> {
  const opened: string[] = []
  for (const careerId of await tx.activeCareerIds()) {
    const id = await openCareerConvocation(tx, careerId, process)
    if (id !== null) opened.push(id)
  }
  return opened
}

export async function openCareerInProgressProcess(tx: ConvocationWriteTx, careerId: string): Promise<string | null> {
  const process = await tx.lockInProgressProcess()
  return process === null ? null : openCareerConvocation(tx, careerId, process)
}

export function timestampMs(milliseconds: number): string {
  const date = new Date(milliseconds)
  const pad = (value: number, length = 2) => String(value).padStart(length, "0")
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}${pad(date.getUTCMilliseconds(), 3)}`
}

export async function notifyConvocationResumed(tx: Pick<ConvocationWriteTx, "notifications" | "teacherSyllabusCounts">, convocation: Pick<LockedConvocation, "id" | "careerLabel">, at: string): Promise<void> {
  for (const teacherId of (await tx.teacherSyllabusCounts([convocation.id])).keys()) {
    await storeInternalNotifications(tx.notifications, {
      eventType: "convocatoria.reanudada",
      deduplicationKey: `convocatoria.reanudada:${convocation.id}:${teacherId}:${at}`,
      recipientIds: [teacherId],
      title: "Se reanudó el proceso de sílabos",
      message: `Ya puede seguir con sus sílabos de ${convocation.careerLabel}.`,
      resourceType: "convocatoria",
      resourceId: convocation.id,
    })
  }
}
