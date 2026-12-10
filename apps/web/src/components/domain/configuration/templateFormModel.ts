import type { RepeatableTableDesign, TemplateField, TemplateSectionPayload } from "@/api/template"
import { isBlank } from "@/components/domain/configuration/templateDraftState"
import {
  DATE_KIND,
  FREE_TEXT_KIND,
  LIST_KIND,
  LIST_LABEL,
  NUMBER_KIND,
  RESPONSE_NODE,
  SCALE_KIND,
  SHORT_TEXT_LABEL,
  TABLE_KIND,
  TIME_KIND,
  emptyAnswer,
  emptyResponse,
  keptAnswer,
  responseAttrs,
  responseFormat,
  responseHasOptions,
  responseRequired,
  responseSetting,
  type ResponseAttrs,
  type ResponseDisplay,
  type ResponseOption,
  type ResponseSettings,
} from "@silabos/shared/lib/responseKinds"
import { isText, type BlockDefinition } from "@silabos/shared/lib/blocks/types"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

export type QuestionType = { id: string; label: string; group: number; kind?: string; display?: ResponseDisplay; singleLine?: boolean }

export const TABLE_TYPE: QuestionType = { id: "tabla-filas", label: "Tabla", group: 3 }
export const LIST_TYPE: QuestionType = { id: "tabla-lista", label: LIST_LABEL, group: 0 }
export const LIST_DESCRIPTION = "El docente agrega las entradas que necesite; en el documento salen con viñetas."
export const FIXED_TABLE_TYPE: QuestionType = { id: "tabla-fija", label: "Tabla", group: 3 }
export const FIXED_TABLE_DESCRIPTION = "Se imprime igual en todos los sílabos. El docente no la llena."
export const FIXED_QUESTIONS_DESCRIPTION = "Se imprime igual en todos los sílabos, con las respuestas del docente a sus preguntas."

export const QUESTION_TYPES: QuestionType[] = [
  { id: "corta", label: SHORT_TEXT_LABEL, group: 0, kind: FREE_TEXT_KIND, singleLine: true },
  { id: "parrafo", label: "Párrafo", group: 0, kind: FREE_TEXT_KIND },
  { id: "lista", label: LIST_LABEL, group: 0, kind: LIST_KIND },
  { id: "opciones", label: "Elegir una", group: 1, kind: "una", display: "lista" },
  { id: "casillas", label: "Elegir varias", group: 1, kind: "varias" },
  { id: "desplegable", label: "Elegir una", group: 1, kind: "una", display: "desplegable" },
  { id: "numero", label: "Número", group: 2, kind: NUMBER_KIND },
  { id: "escala", label: "Escala lineal", group: 3, kind: SCALE_KIND },
  TABLE_TYPE,
  FIXED_TABLE_TYPE,
  { id: "fecha", label: "Fecha", group: 2, kind: DATE_KIND },
  { id: "hora", label: "Hora", group: 2, kind: TIME_KIND },
  { id: "tabla", label: "Tabla", group: 4, kind: TABLE_KIND },
]

const PARAGRAPH_TYPE = QUESTION_TYPES.find((type) => type.id === "parrafo")!

export const NEW_OPTION: ResponseOption = { const: "o1", title: "Opción 1" }

export type Question = { type: QuestionType; required: boolean; format: boolean; options: ResponseOption[]; attrs: ResponseAttrs | null }
export type FormCard =
  | { kind: "pregunta"; question: Question }
  | { kind: "tabla"; block: string }
  | { kind: "texto-fijo" }
  | { kind: "texto-respuestas" }
  | { kind: "diseno-fijo" }
export type QuestionChange = Partial<Pick<Question, "type" | "required" | "format" | "options">> & { settings?: ResponseSettings }

const FIXED_LABELS = { "texto-fijo": "Texto fijo", "texto-respuestas": "Texto con respuestas", "diseno-fijo": "Diseño fijo" } as const
const TEXT_BLOCKS = new Set(["paragraph", "heading", "bulletList", "orderedList", "listItem", "text", "hardBreak", "variable"])

export const designedType = (type: QuestionType): boolean => type.id === TABLE_TYPE.id || type.id === LIST_TYPE.id || type.id === FIXED_TABLE_TYPE.id
export const choosable = (type: QuestionType): boolean => Boolean(type.kind) || designedType(type)
export const entriesTable = (design: RepeatableTableDesign | null | undefined, definition: BlockDefinition | null | undefined): boolean => {
  if (design) return design.shape === "entries"
  const lists = Object.values(definition?.value ?? {})
  return lists.length === 1 && lists[0]!.type === "array" && isText(lists[0]!.items)
}
export const hasOptions = (type: QuestionType): boolean => Boolean(type.kind && responseHasOptions(type.kind))
export const cardLabel = (card: FormCard): string => (card.kind === "pregunta" ? card.question.type.label : card.kind === "tabla" ? TABLE_TYPE.label : FIXED_LABELS[card.kind])
export const cardTypeId = (card: FormCard): string => (card.kind === "pregunta" ? card.question.type.id : card.kind)

const blocksOf = (content: DocumentNode): DocumentNode[] => content.content ?? []

export const withFixedTable = (card: FormCard, field: TemplateField, fixed: (kind: string) => boolean): FormCard => {
  if (card.kind !== "diseno-fijo") return card
  const blocks = blocksOf(field.content)
  const kind = blocks.length === 1 && blocks[0]!.type === "documentBlock" ? String(blocks[0]!.attrs?.kind ?? "") : ""
  return kind && fixed(kind) ? { kind: "tabla", block: kind } : card
}

export const fieldBlocks = (field: TemplateField): string[] => [
  ...new Set(blocksOf(field.content).flatMap((node) => (node.type === "documentBlock" && typeof node.attrs?.kind === "string" ? [node.attrs.kind] : []))),
]

const soleResponse = (content: DocumentNode): DocumentNode | null => {
  const blocks = blocksOf(content)
  const inlines = blocks.flatMap((block) => block.content ?? [])
  if (blocks.length === 0 || blocks.some((block) => block.type !== "paragraph") || inlines.length !== 1 || inlines[0]!.type !== RESPONSE_NODE) return null
  return inlines[0]!
}

export const questionTypeOf = (attrs: ResponseAttrs): QuestionType | null =>
  QUESTION_TYPES.find(
    (type) => type.kind === attrs.kind && (!type.display || type.display === responseSetting(attrs, "display")) && Boolean(type.singleLine) === (attrs.singleLine === true),
  ) ?? null

const flatValue = (value: unknown): boolean => value === null || typeof value !== "object" || (!Array.isArray(value) && Object.values(value).every((item) => item === null || typeof item !== "object"))

const rowsTable = (node: DocumentNode): boolean => {
  const value = node.attrs?.value
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false
  const lists = Object.values(value)
  return lists.length === 1 && Array.isArray(lists[0]) && (lists[0] as unknown[]).every(flatValue)
}

const onlyText = (node: DocumentNode): boolean => TEXT_BLOCKS.has(node.type) && (node.content ?? []).every(onlyText)
const textOrAnswer = (node: DocumentNode): boolean => node.type === RESPONSE_NODE || (TEXT_BLOCKS.has(node.type) && (node.content ?? []).every(textOrAnswer))

export const cardOf = (field: TemplateField): FormCard => {
  const content = field.content
  const response = soleResponse(content)
  if (response) {
    const attrs = responseAttrs(response)
    const type = questionTypeOf(attrs)
    if (!type) return { kind: "diseno-fijo" }
    return { kind: "pregunta", question: { type, required: responseRequired(attrs), format: responseFormat(attrs, true), options: attrs.options, attrs } }
  }
  const teacher = field.quien_llena !== "institucional"
  if (teacher && isBlank(content)) {
    return { kind: "pregunta", question: { type: PARAGRAPH_TYPE, required: (content.attrs as Record<string, unknown> | undefined)?.optional !== true, format: true, options: [], attrs: null } }
  }
  const blocks = blocksOf(content)
  if (blocks.length === 1 && blocks[0]!.type === "documentBlock") return rowsTable(blocks[0]!) ? { kind: "tabla", block: String(blocks[0]!.attrs?.kind ?? "") } : { kind: "diseno-fijo" }
  if (!teacher && blocks.every(onlyText)) return { kind: "texto-fijo" }
  if (teacher && blocks.length > 0 && blocks.every(textOrAnswer)) return { kind: "texto-respuestas" }
  return { kind: "diseno-fijo" }
}

const logicOf = (attrs: ResponseAttrs | null) => (attrs ? { ...(attrs.id ? { id: attrs.id } : {}), ...(attrs.showIf ? { showIf: attrs.showIf } : {}) } : {})

const settingsOf = (attrs: ResponseAttrs | null): ResponseSettings => {
  if (!attrs) return {}
  const { kind: _kind, options: _options, value: _value, id: _id, showIf: _showIf, ...settings } = attrs
  void [_kind, _options, _value, _id, _showIf]
  return settings
}

const TABLE_START = { rows: 3, columns: 3 }
const blankCell = (): DocumentNode => ({ type: "tableCell", attrs: { colspan: 1, rowspan: 1, colwidth: null }, content: [{ type: "paragraph" }] })
const blankTable = (): DocumentNode => ({
  type: "table",
  content: Array.from({ length: TABLE_START.rows }, () => ({ type: "tableRow", content: Array.from({ length: TABLE_START.columns }, blankCell) })),
})
const written = (node: DocumentNode): boolean => node.type === "text" || node.type === RESPONSE_NODE || (node.content ?? []).some(written)

const openText = (question: Question, next: Question): boolean =>
  next.type.kind === FREE_TEXT_KIND && !next.type.singleLine && next.required && next.format && !question.attrs?.id && !question.attrs?.showIf && !question.attrs?.help

const textSettings = (next: Question): ResponseSettings => {
  if (next.type.kind !== FREE_TEXT_KIND) return {}
  return next.type.singleLine ? { singleLine: true, format: undefined } : { singleLine: false, format: next.format }
}

const withInline = (content: DocumentNode, inline: DocumentNode[]): DocumentNode => {
  const blocks = blocksOf(content)
  const holder = blocks.findIndex((block) => (block.content ?? []).some((node) => node.type === RESPONSE_NODE))
  const index = holder < 0 ? 0 : holder
  const target = blocks[index] ?? { type: "paragraph" }
  const { content: _previous, ...paragraph } = target
  void _previous
  const placed = { ...paragraph, ...(inline.length ? { content: inline } : {}) }
  return { ...content, content: blocks.length ? blocks.map((block, position) => (position === index ? placed : block)) : [placed] }
}

const withoutOptional = (content: DocumentNode): DocumentNode => {
  const { attrs, ...document } = content
  if (!attrs || !("optional" in attrs)) return content
  const rest: NonNullable<DocumentNode["attrs"]> = { ...attrs }
  delete rest.optional
  return Object.keys(rest).length ? { ...document, attrs: rest } : document
}

export const withQuestion = (source: DocumentNode, question: Question, { settings: changed, ...change }: QuestionChange): DocumentNode => {
  const next: Question = { ...question, ...change }
  const kind = next.type.kind
  if (!kind) return source
  const content = withoutOptional(source)
  if (openText(question, next)) return withInline(content, [])
  const settings: ResponseSettings = {
    ...(kind === TABLE_KIND ? { table: blankTable() } : {}),
    ...settingsOf(question.attrs),
    ...changed,
    required: next.required,
    ...(next.type.display ? { display: next.type.display } : {}),
    ...textSettings(next),
  }
  const options = responseHasOptions(kind) ? next.options : []
  const node = emptyResponse(kind, options, settings, logicOf(question.attrs))
  const sameKind = question.attrs?.kind === kind
  const value = !sameKind ? emptyAnswer(kind) : responseHasOptions(kind) ? keptAnswer(question.attrs!.value, options) : question.attrs!.value
  return withInline(content, [{ ...node, attrs: { ...node.attrs, value: value as never } }])
}

export const changeType = (question: Question, type: QuestionType): QuestionChange => {
  const keeps = hasOptions(type) && hasOptions(question.type)
  return { type, options: keeps ? question.options : hasOptions(type) ? [NEW_OPTION] : [] }
}

const untouchedOptions = (options: ResponseOption[]): boolean => options.every((option) => option.title === NEW_OPTION.title)
export const losesTable = (question: Question, type: QuestionType): boolean => question.type.kind === TABLE_KIND && type.kind !== TABLE_KIND && Boolean(question.attrs?.table && written(question.attrs.table))
export const losesOptions = (question: Question, type: QuestionType): boolean => hasOptions(question.type) && !hasOptions(type) && !untouchedOptions(question.options)

export const changedSections = (before: TemplateSectionPayload[], after: TemplateSectionPayload[]): string[] => {
  if (!before.length) return []
  const previous = new Map(before.map((section) => [section.id, section.fields]))
  return after
    .filter((section) => {
      const fields = previous.get(section.id)
      return fields === undefined || (fields !== section.fields && JSON.stringify(fields) !== JSON.stringify(section.fields))
    })
    .map((section) => section.id)
}
