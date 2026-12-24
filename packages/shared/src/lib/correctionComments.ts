import { JUSTIFICATION_MAX } from "../schemas/syllabus"

export type CorrectionComment = {
  section_key: string
  field_key: string
  label: string
  part: string | null
  quote: string | null
  text: string
}

export const CORRECTION_STAGE_NAMES = { coordinacion: "Coordinación", biblioteca: "Biblioteca" } as const

export function correctionCommentPlace(comment: Pick<CorrectionComment, "label" | "part">): string {
  return comment.part ? `${comment.label} › ${comment.part}` : comment.label
}

export function correctionCommentsText(comments: readonly CorrectionComment[]): string {
  const text = comments.map((comment) => `${correctionCommentPlace(comment)}: ${comment.text}`).join("\n")
  return text.length > JUSTIFICATION_MAX ? `${text.slice(0, JUSTIFICATION_MAX - 1)}…` : text
}

export function correctionNote(text: string, comments: readonly CorrectionComment[]): string | null {
  return comments.length > 0 && text === correctionCommentsText(comments) ? null : text
}

const withoutSpaces = (text: string): string => text.replace(/\s+/gu, "")

export function quoteWithin(text: string, quote: string): boolean {
  return withoutSpaces(text).includes(withoutSpaces(quote))
}
