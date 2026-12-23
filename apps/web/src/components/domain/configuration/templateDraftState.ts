import type { TemplateDraftPayload, TemplateField, TemplateSectionPayload } from "@/api/template"
import { uniqueKey } from "@/components/domain/configuration/templateStructure"
import type { DocumentLayout, DocumentStyleDraft } from "@/lib/documentLayout"
import { responseIds, withNewResponseIds } from "@/lib/responseConditions"
import type { PresetDraft, VariableDrafts } from "@/lib/templateData"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

export type DraftSections = TemplateSectionPayload[]
export type DraftState = { sections: DraftSections; title: string; layout: DocumentLayout; style: DocumentStyleDraft | null; variables: VariableDrafts | null; presets: PresetDraft[] | null }

export const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T
export const moved = <T>(items: T[], index: number, direction: -1 | 1): T[] => {
  const next = [...items]
  const [item] = next.splice(index, 1)
  next.splice(index + direction, 0, item!)
  return next
}
export const inserted = <T>(items: T[], index: number, item: T): T[] => [...items.slice(0, index), item, ...items.slice(index)]
export const isBlank = (content: DocumentNode): boolean => (content.content ?? []).every((node) => node.type === "paragraph" && !(node.content ?? []).length)

const TEMPORARY_ID = "nuevo-"
let temporary = 0
export const isTemporaryId = (id: string): boolean => id.startsWith(TEMPORARY_ID)

export const temporaryId = (): string => {
  temporary += 1
  return `${TEMPORARY_ID}${temporary}`
}
export const unsavedKeys = (sections: DraftSections): string[] => sections.flatMap((section) => section.fields).filter((field) => field.id.startsWith(TEMPORARY_ID)).map((field) => field.key)

export const copyField = (field: TemplateField, used: string[], label: string, responses: Set<string>): TemplateField => {
  const key = uniqueKey(field.key, "pregunta", used)
  used.push(key)
  return { ...clone(field), id: temporaryId(), key, label, content: withNewResponseIds(clone(field.content), responses) }
}

export const copyFields = (fields: TemplateField[], used: string[], responses: Set<string>): TemplateField[] => {
  const renamed = new Map<string, string>()
  const copies = fields.map((field) => {
    const copy = copyField(field, used, field.label, responses)
    const ids = responseIds([copy.content])
    responseIds([field.content]).forEach((id, index) => renamed.set(id, ids[index]!))
    return copy
  })
  const ofCopy = (response: string): string => renamed.get(response) ?? response
  return copies.map((field) => {
    const condition = field.show_if
    if (!condition) return field
    const rules = condition.rules?.map((rule) => ({ ...rule, response: ofCopy(rule.response) }))
    return { ...field, show_if: { ...condition, response: ofCopy(condition.response), ...(rules ? { rules } : {}) } }
  })
}

export const draftSections = (sections: DraftSections): TemplateDraftPayload["sections"] => sections.map((section) => ({
  key: section.key,
  title: section.title.trim(),
  orientation: section.orientation,
  fields: section.fields.map((field) => ({
    key: field.key,
    label: field.label.trim(),
    quien_llena: field.quien_llena,
    content: field.content,
    ...(field.show_if ? { show_if: field.show_if } : {}),
    ...(field.help?.trim() ? { help: field.help.trim() } : {}),
  })),
}))

export const draftPayload = (state: DraftState, savedTitle: string): TemplateDraftPayload => {
  const newFields = unsavedKeys(state.sections)
  return {
    version: 1,
    ...(newFields.length ? { new_fields: newFields } : {}),
    title: state.title.trim() || savedTitle,
    layout: state.layout,
    ...(state.style ? { document: state.style } : {}),
    sections: draftSections(state.sections),
    teacher_fields: state.sections.flatMap((section) => section.fields).filter((field) => field.quien_llena !== "institucional").map((field) => field.key),
    ...(state.variables ? { variables: state.variables } : {}),
    ...(state.presets ? { presets: state.presets } : {}),
  }
}
