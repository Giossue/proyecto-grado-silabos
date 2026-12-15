import type { TemplateField, TemplateSectionPayload } from "@/api/template"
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
  type ResponseSettingName,
  type ResponseSettings,
} from "@silabos/shared/lib/responseKinds"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

export type QuestionType = { id: string; label: string; group: number; kind: string; display?: ResponseDisplay; singleLine?: boolean }

export const QUESTION_TYPES: QuestionType[] = [
  { id: "corta", label: SHORT_TEXT_LABEL, group: 0, kind: FREE_TEXT_KIND, singleLine: true },
  { id: "parrafo", label: "Párrafo", group: 0, kind: FREE_TEXT_KIND },
  { id: "lista", label: LIST_LABEL, group: 0, kind: LIST_KIND },
  { id: "opciones", label: "Elegir y mostrar", group: 1, kind: "una", display: "lista" },
  { id: "casillas", label: "Elegir varias", group: 1, kind: "varias" },
  { id: "desplegable", label: "Elegir una", group: 1, kind: "una", display: "desplegable" },
  { id: "numero", label: "Número", group: 2, kind: NUMBER_KIND },
  { id: "escala", label: "Escala lineal", group: 2, kind: SCALE_KIND },
  { id: "fecha", label: "Fecha", group: 2, kind: DATE_KIND },
  { id: "hora", label: "Hora", group: 2, kind: TIME_KIND },
  { id: "tabla", label: "Tabla", group: 4, kind: TABLE_KIND },
]

const PARAGRAPH_TYPE = QUESTION_TYPES.find((type) => type.id === "parrafo")!

export const NEW_OPTION: ResponseOption = { const: "o1", title: "Opción 1" }
export const YES_NO: ResponseOption[] = [{ const: "o1", title: "Sí" }, { const: "o2", title: "No" }]

export type Question = { type: QuestionType; required: boolean; format: boolean; options: ResponseOption[]; attrs: ResponseAttrs | null }
export type FormCard = { kind: "pregunta"; question: Question } | { kind: "anterior" }
export type QuestionChange = Partial<Pick<Question, "type" | "required" | "format" | "options">> & { settings?: ResponseSettings }

export const hasOptions = (type: QuestionType): boolean => responseHasOptions(type.kind)
export const cardLabel = (card: FormCard): string => (card.kind === "pregunta" ? card.question.type.label : "Pregunta del formato anterior")

const blocksOf = (content: DocumentNode): DocumentNode[] => content.content ?? []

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

export const cardOf = (field: TemplateField): FormCard => {
  const content = field.content
  const response = soleResponse(content)
  if (response) {
    const attrs = responseAttrs(response)
    const type = questionTypeOf(attrs)
    if (!type) return { kind: "anterior" }
    return { kind: "pregunta", question: { type, required: responseRequired(attrs), format: responseFormat(attrs, true), options: attrs.options, attrs } }
  }
  if (field.quien_llena !== "institucional" && isBlank(content)) {
    return { kind: "pregunta", question: { type: PARAGRAPH_TYPE, required: (content.attrs as Record<string, unknown> | undefined)?.optional !== true, format: true, options: [], attrs: null } }
  }
  return { kind: "anterior" }
}

const logicOf = (attrs: ResponseAttrs | null) => (attrs ? { ...(attrs.id ? { id: attrs.id } : {}), ...(attrs.showIf ? { showIf: attrs.showIf } : {}) } : {})

const settingsOf = (attrs: ResponseAttrs | null): ResponseSettings => {
  if (!attrs) return {}
  const { kind: _kind, options: _options, value: _value, id: _id, showIf: _showIf, ...settings } = attrs
  void [_kind, _options, _value, _id, _showIf]
  return settings
}

const KIND_SETTINGS: Array<[string, ResponseSettingName[]]> = [[LIST_KIND, ["minEntries", "maxEntries"]], [NUMBER_KIND, ["decimals"]], [TABLE_KIND, ["table"]], [FREE_TEXT_KIND, ["textRule", "textValue", "textMessage"]]]

const settingsFor = (settings: ResponseSettings, kind: string): ResponseSettings => {
  const kept = { ...settings }
  for (const [owner, names] of KIND_SETTINGS) if (owner !== kind) for (const name of names) delete kept[name]
  return kept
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
  return next.type.singleLine ? { singleLine: true, format: undefined } : { singleLine: false, format: next.format, textRule: undefined, textValue: undefined, textMessage: undefined }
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
  const content = withoutOptional(source)
  if (openText(question, next)) return withInline(content, [])
  const settings: ResponseSettings = {
    ...(kind === TABLE_KIND ? { table: blankTable() } : {}),
    ...settingsFor(settingsOf(question.attrs), kind),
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
  if (type.id === "opciones" && untouchedOptions(question.options)) return { type, options: YES_NO }
  const keeps = hasOptions(type) && hasOptions(question.type)
  return { type, options: keeps ? question.options : hasOptions(type) ? [NEW_OPTION] : [] }
}

const untouchedOptions = (options: ResponseOption[]): boolean => options.every((option) => option.title === NEW_OPTION.title)
export const losesTable = (question: Question, type: QuestionType): boolean => question.type.kind === TABLE_KIND && type.kind !== TABLE_KIND && Boolean(question.attrs?.table && written(question.attrs.table))
export const losesOptions = (question: Question, type: QuestionType): boolean => hasOptions(question.type) && !hasOptions(type) && !untouchedOptions(question.options)
export const losesLimits = (question: Question, type: QuestionType): boolean => question.type.kind === LIST_KIND && type.kind !== LIST_KIND && Boolean(question.attrs?.minEntries || question.attrs?.maxEntries)
export const losesValidation = (question: Question, type: QuestionType): boolean => question.type.id === "corta" && type.id !== "corta" && Boolean(question.attrs?.textRule)
export const losesDecimals = (question: Question, type: QuestionType): boolean => question.type.kind === NUMBER_KIND && type.kind !== NUMBER_KIND && question.attrs?.decimals === true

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
