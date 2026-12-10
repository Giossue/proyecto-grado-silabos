import type { DesignedTable, RepeatableTableDesign, TemplateDraftPayload, TemplateField, TemplateSectionPayload } from "@/api/template"
import { uniqueKey } from "@/components/domain/configuration/templateStructure"
import type { DocumentLayout, DocumentStyleDraft } from "@/lib/documentLayout"
import { withNewResponseIds } from "@/lib/responseConditions"
import type { PresetDraft, VariableDrafts } from "@/lib/templateData"
import type { BlockDefinition } from "@silabos/shared/lib/blocks/types"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

export type DraftSections = TemplateSectionPayload[]
export type DraftTable = { definition: BlockDefinition; design: RepeatableTableDesign | null; code?: boolean }
export type DraftTables = Record<string, DraftTable>
export type DraftState = { sections: DraftSections; title: string; layout: DocumentLayout; style: DocumentStyleDraft | null; tables: DraftTables; variables: VariableDrafts | null; presets: PresetDraft[] | null; document?: DocumentNode | null }

export const NO_TABLES: DraftTables = {}

export const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T
export const moved = <T>(items: T[], index: number, direction: -1 | 1): T[] => {
  const next = [...items]
  const [item] = next.splice(index, 1)
  next.splice(index + direction, 0, item!)
  return next
}
export const inserted = <T>(items: T[], index: number, item: T): T[] => [...items.slice(0, index), item, ...items.slice(index)]
export const isBlank = (content: DocumentNode): boolean => (content.content ?? []).every((node) => node.type === "paragraph" && !(node.content ?? []).length)
export const withTableValues = (content: DocumentNode, kind: string, table: DesignedTable): DocumentNode => {
  const list = table.design.list
  return {
    ...content,
    content: (content.content ?? []).map((node) => {
      const rows = (node.attrs?.value as Record<string, unknown> | undefined)?.[list]
      return node.type === "documentBlock" && node.attrs?.kind === kind && Array.isArray(rows) && rows.length > table.design.max ? { ...node, attrs: { ...node.attrs, value: table.initial } } : node
    }),
  }
}

const TEMPORARY_ID = "nuevo-"
let temporary = 0
export const temporaryId = (): string => {
  temporary += 1
  return `${TEMPORARY_ID}${temporary}`
}
export const unsavedKeys = (sections: DraftSections): string[] => sections.flatMap((section) => section.fields).filter((field) => field.id.startsWith(TEMPORARY_ID)).map((field) => field.key)

export const copyField = (field: TemplateField, used: string[], label: string, responses: Set<string>): TemplateField => {
  const key = uniqueKey(field.key, "campo", used)
  used.push(key)
  return { ...clone(field), id: temporaryId(), key, label, content: withNewResponseIds(clone(field.content), responses) }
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
    ...(field.label_in_document === false ? { label_in_document: false as const } : {}),
    ...(field.help?.trim() ? { help: field.help.trim() } : {}),
  })),
}))

const tableChanges = (tables: DraftTables, code: boolean, name: "block_changes" | "block_code"): Partial<TemplateDraftPayload> => {
  const changed = Object.entries(tables).filter(([, table]) => Boolean(table.code) === code)
  return changed.length ? { [name]: Object.fromEntries(changed.map(([kind, table]) => [kind, table.definition])) } : {}
}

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
    ...tableChanges(state.tables, false, "block_changes"),
    ...tableChanges(state.tables, true, "block_code"),
    ...(state.variables ? { variables: state.variables } : {}),
    ...(state.presets ? { presets: state.presets } : {}),
  }
}
