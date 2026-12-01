import { toast } from "@/lib/toast"
import { OWN_TEXT_LOSS_MODE } from "@silabos/shared/schemas/imports"

export const purgeMessageOf = (errors: Record<string, string[] | undefined>): string | undefined => errors.purge_required?.[0]

export const announcePurge = (message: string): void => {
  toast.info(message)
}

export type OwnTextLoss = { message: string; subjects: string[] }

export const ownTextLossOf = (errors: Record<string, string[] | undefined>): OwnTextLoss | null => {
  const message = purgeMessageOf(errors)
  if (message === undefined || !errors.purge_mode?.includes(OWN_TEXT_LOSS_MODE)) return null
  return { message, subjects: errors.purge_subjects ?? [] }
}

export const namesList = (names: string[]): string => new Intl.ListFormat("es", { type: "conjunction" }).format(names)
