import type { CorrectionComment } from "@silabos/shared/lib/correctionComments"
import { quoteWithin } from "@silabos/shared/lib/correctionComments"
import type { CorrectionCommentInput } from "@silabos/shared/schemas/syllabus"
import { isPhpArray, list, record } from "../configuration/phpValues"
import { INSTITUTIONAL } from "../configuration/templateRuntime"
import { flatten } from "./revisionDiff"

export const TEMPLATE_PART = "Este contenido proviene de la plantilla de Administración."
export const NOT_TEACHER_PART = "El docente no puede editar este campo."
export const NOT_SENT = "Ese campo no está en el sílabo enviado."
export const QUOTE_NOT_FOUND = "La cita no está en ese campo."

function written(node: unknown): string {
  if (!isPhpArray(node)) return ""
  const current = record(node)
  if (current.type === "text") return typeof current.text === "string" ? current.text : ""
  return list(current.content ?? []).map(written).join(" ")
}

function trimmedOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null
}

export function anchoredComments(snapshot: unknown, inputs: CorrectionCommentInput[], editable: ReadonlySet<string>): CorrectionComment[] | Record<string, string[]> {
  const fields = flatten(snapshot)
  const errors: Record<string, string[]> = {}
  const comments: CorrectionComment[] = []
  inputs.forEach((input, position) => {
    const field = fields.get(`${input.section_key}.${input.field_key}`)
    const problem = field === undefined ? NOT_SENT : field.quien_llena === INSTITUTIONAL ? TEMPLATE_PART : editable.has(field.field_key) ? null : NOT_TEACHER_PART
    if (problem !== null || field === undefined) {
      errors[`comments.${position}.field_key`] = [problem ?? NOT_SENT]
      return
    }
    const quote = typeof input.quote === "string" && input.quote.trim() !== "" ? input.quote : null
    if (quote !== null && !quoteWithin(written(field.value), quote)) {
      errors[`comments.${position}.quote`] = [QUOTE_NOT_FOUND]
      return
    }
    comments.push({
      section_key: field.section_key,
      field_key: field.field_key,
      label: field.label.trim() || field.section_title,
      part: trimmedOrNull(input.part),
      quote,
      text: input.text.trim(),
    })
  })
  return Object.keys(errors).length > 0 ? errors : comments
}

export function storedComments(value: unknown): CorrectionComment[] {
  const parsed = typeof value === "string" ? (JSON.parse(value) as unknown) : value
  return (Array.isArray(parsed) ? parsed : []).filter((item): item is CorrectionComment => typeof item === "object" && item !== null && typeof (item as CorrectionComment).field_key === "string")
}

/** The words of an answer, without its format: text nodes and what a response holds (lists, tables, choices). */
export function answerText(node: unknown, words: string[] = []): string[] {
  if (Array.isArray(node)) {
    for (const item of node) answerText(item, words)
    return words
  }
  if (typeof node !== "object" || node === null) return words
  for (const [key, value] of Object.entries(node)) {
    if (key === "text" && typeof value === "string") words.push(value.trim())
    else if (key === "value") collectLeaves(value, words)
    else if (key === "content" || key === "attrs") answerText(value, words)
  }
  return words
}

function collectLeaves(value: unknown, words: string[]): void {
  if (typeof value === "string" || typeof value === "number") words.push(String(value).trim())
  else if (Array.isArray(value)) value.forEach((item) => collectLeaves(item, words))
  else if (typeof value === "object" && value !== null) {
    for (const key of Object.keys(value).sort()) {
      const inner = (value as Record<string, unknown>)[key]
      if (typeof inner === "object" && inner !== null && "type" in inner) answerText(inner, words)
      else collectLeaves(inner, words)
    }
  }
}

/** True when every answer the sent version had reads the same now: only the words count, not their format. */
export function sameAnswersText(sentSnapshot: unknown, current: (fieldKey: string) => unknown): boolean {
  for (const raw of list(record(sentSnapshot).sections ?? [])) {
    for (const field of list(record(raw).fields ?? []).map(record)) {
      const key = String(field.key ?? "")
      if (key === "") continue
      const now = current(key)
      if (now === undefined) continue
      const before = answerText(field.document ?? null).filter(Boolean).join(" ")
      if (before !== answerText(now).filter(Boolean).join(" ")) return false
    }
  }
  return true
}
