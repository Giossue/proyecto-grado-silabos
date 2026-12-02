import { OWN_TEXT_LOSS_MODE } from "@silabos/shared/schemas/imports"
import { purgeQuestion } from "@/state/shellDialogs"

export const purgeMessageOf = (errors: Record<string, string[] | undefined>): string | undefined => errors.purge_required?.[0]

/** The person chose «Cancelar»: nothing was changed, so the screen shows no error. */
export class PurgeCancelled extends Error {
  constructor() {
    super("Cambio cancelado")
    this.name = "PurgeCancelled"
  }
}

export const isPurgeCancelled = (reason: unknown): reason is PurgeCancelled => reason instanceof PurgeCancelled

let pending: Promise<unknown> = Promise.resolve()

/**
 * Shows `PurgeConfirmDialog` with the server message (what is lost) and resolves `true` only with «Continuar».
 * One question at a time: a second one waits until the first is answered.
 */
export const askPurge = (message: string): Promise<boolean> => {
  const answer = pending.then(() => new Promise<boolean>((resolve) => {
    purgeQuestion.value = { message, resolve }
  }))
  pending = answer
  return answer
}

export const answerPurge = (confirmed: boolean): void => {
  const question = purgeQuestion.value
  if (!question) return
  purgeQuestion.value = null
  question.resolve(confirmed)
}

export type OwnTextLoss = { message: string; subjects: string[] }

export const ownTextLossOf = (errors: Record<string, string[] | undefined>): OwnTextLoss | null => {
  const message = purgeMessageOf(errors)
  if (message === undefined || !errors.purge_mode?.includes(OWN_TEXT_LOSS_MODE)) return null
  return { message, subjects: errors.purge_subjects ?? [] }
}

export const namesList = (names: string[]): string => new Intl.ListFormat("es", { type: "conjunction" }).format(names)
