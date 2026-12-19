import type { CorrectionComment } from "@silabos/shared/lib/correctionComments"
import { quoteWithin } from "@silabos/shared/lib/correctionComments"
import type { CorrectionCommentInput } from "@silabos/shared/schemas/syllabus"
import { isPhpArray, list, record } from "../configuration/phpValues"
import { INSTITUTIONAL } from "../configuration/templateRuntime"
import { canonicalJson, flatten } from "./revisionDiff"

export const TEMPLATE_PART = "Esto lo pone la plantilla de Administración."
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

export function sentDocuments(snapshot: unknown): Map<string, unknown> {
  const documents = new Map<string, unknown>()
  for (const raw of list(record(snapshot).sections ?? [])) {
    const section = record(raw)
    const fields = section.fields !== undefined && section.fields !== null ? list(section.fields) : list(section.blocks ?? []).flatMap((block) => list(record(block).fields ?? []))
    for (const field of fields.map(record)) documents.set(`${String(section.key ?? "")}.${String(field.key ?? "")}`, field.document ?? null)
  }
  return documents
}

/** Left alignment is how text shows anyway: a document saved with or without it is the same document. */
function withoutDefaultAlignment(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(withoutDefaultAlignment)
  if (typeof node !== "object" || node === null) return node
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(node)) {
    if (key === "attrs" && typeof value === "object" && value !== null && !Array.isArray(value)) {
      const attrs = Object.fromEntries(Object.entries(value).filter(([name, attr]) => !(name === "textAlign" && (attr === "left" || attr === null))))
      if (Object.keys(attrs).length > 0) result[key] = withoutDefaultAlignment(attrs)
      continue
    }
    result[key] = withoutDefaultAlignment(value)
  }
  return result
}

export function withChanges(comments: CorrectionComment[], sent: Map<string, unknown>, current: (fieldKey: string) => unknown): (CorrectionComment & { changed: boolean })[] {
  return comments.map((comment) => {
    const before = sent.get(`${comment.section_key}.${comment.field_key}`)
    const now = current(comment.field_key)
    return { ...comment, changed: before !== undefined && now !== undefined && canonicalJson(withoutDefaultAlignment(before)) !== canonicalJson(withoutDefaultAlignment(now)) }
  })
}
