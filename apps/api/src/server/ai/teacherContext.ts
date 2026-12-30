import type { AssistantInstructions } from "@silabos/shared/lib/assistantInstructions"
import type { CorrectionComment } from "@silabos/shared/lib/correctionComments"
import { optionsForTarget, type OptionBankEntry } from "@silabos/shared/lib/optionBank"
import { DATE_KIND, entriesHint, LIST_KIND, NUMBER_KIND, numberRange, responseAttrs, responseLines, responseMany, responseRequired, responseScale, SCALE_KIND, TABLE_KIND, TIME_KIND, type ResponseAttrs } from "@silabos/shared/lib/responseKinds"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { usesSystemData } from "@silabos/shared/schemas/templateForm"
import { templateOptionTargets } from "../academic/optionBank"
import { isPhpArray, list, phpEquals, phpString, record, type PhpRecord } from "../configuration/phpValues"
import { profileTemplates } from "../configuration/subjectProfileFields"
import { fieldSection, resolveVariables, teacherEditable, teacherHelpOf, teacherTemplate, templateFields, type SyllabusTemplate, type TemplateField } from "../configuration/templatePresentation"
import { fieldResponseNormalize } from "../configuration/fieldResponses"
import { responseVisible, syllabusConditions, type Answers } from "../configuration/responseConditions"
import { hasOwnText, openShape, teacherEdits, writtenValue } from "../configuration/teacherText"
import {
  fieldConditions,
  normalizeFieldDocument,
  plainText,
  RESPONSE_NODE,
  responseTemplate,
  TemplateValidationError,
  withoutOwnOptions,
  type TemplateDefinition,
} from "../configuration/templateRuntime"
import type { TemplateStore } from "../shared/templateStore"
import type { DraftSyllabus } from "../syllabus/draftField"
import { missedHours } from "../syllabus/draftValidation"
import { buildIdentification, identificationOf, type IdentificationSource } from "../syllabus/identificationCard"
import { aiReadableFields, holdsDisabilityData, mentionsDisability } from "./readableFields"
import { subjectLabel, type Curriculum } from "./teacherCurriculum"
import type { SupportDocuments } from "./teacherDocuments"
import { teacherTableText, type PlannedHours } from "./teacherTables"

export const SYSTEM_DATA = "[dato del sistema]"
export const OMITTED = "[contenido omitido]"

const RETURNED = "correccion_solicitada"
const EMPTY_ENTRY = "[vacío]"
const UNCHOSEN = "[sin elegir]"
const WRITING_SPACE = "espacio para escribir"
const OPTIONAL = "Opcional"
const BOX_EXAMPLE = "ejemplo que se ve en el recuadro vacío"
const SAME_LINE = " · "

export type SubjectData = {
  asignatura: string
  codigo: string
  ciclo: string
  carrera: string
  malla: string
  prerrequisitos: string[]
  horas_docencia: string
  horas_practicas: string
  horas_autonomas: string
  horas_totales: string
  creditos: string
}

export type RequestedCorrection = { by: string; note: string | null; comments: CorrectionComment[] }

export type SnapshotSource = {
  template: SyllabusTemplate
  templates: Record<string, PhpRecord>
  values: Map<string, unknown>
  variables?: Record<string, string>
  allowedKeys: ReadonlySet<string>
  academicContext: unknown
  curriculum: Curriculum | null
  documents: SupportDocuments | null
  optionBank?: OptionBankEntry[]
  correction?: RequestedCorrection | null
  instructions?: AssistantInstructions
}

export type SyllabusReading = {
  templates: TemplateStore
  values(syllabusId: string): Promise<Map<string, unknown>>
  identification(syllabusId: string): Promise<IdentificationSource>
  academicContext(syllabusId: string): Promise<unknown>
  curriculum(syllabusId: string): Promise<Curriculum | null>
  documents(syllabusId: string): Promise<SupportDocuments | null>
  allowedKeys(): Promise<Set<string>>
  correction(syllabusId: string): Promise<RequestedCorrection | null>
  instructions?(): Promise<AssistantInstructions>
}

export type CareerOptions = { label: string; options: string[] }
export type FieldCorrection = Pick<CorrectionComment, "part" | "quote" | "text">
export type ReadableField = {
  field: TemplateField
  sectionTitle: string
  label: string
  text: string
  help: string | null
  rules: string[]
  options: CareerOptions[]
  corrections: FieldCorrection[]
  missed: string[]
  empty: boolean
  locked: boolean
}
export type ReturnedSyllabus = { by: string; note: string | null; unseen: number }
export type AssistantSnapshot = SnapshotSource & { subject: SubjectData; fields: ReadableField[]; firstIncomplete: string | null; returned: ReturnedSyllabus | null }

type Rendering = { definition: TemplateDefinition; answers: Answers; hours: PlannedHours }

export function sendable(text: string, definition: TemplateDefinition): string {
  return holdsDisabilityData(text, definition) ? OMITTED : text
}

const contextText = (context: unknown, ...path: string[]): string => {
  let value: unknown = context
  for (const key of path) value = typeof value === "object" && value !== null ? (value as PhpRecord)[key] : undefined
  return typeof value === "string" || typeof value === "number" ? String(value).trim() : ""
}

function subjectData(context: unknown, curriculum: Curriculum | null, definition: TemplateDefinition): SubjectData {
  const found = buildIdentification(context, [], [], [])
  const safe = (value: string) => sendable(value, definition)
  const code = contextText(context, "subject", "code")
  const live = curriculum?.subjects.find((subject) => subject.code === code)
  const stored = (() => {
    const given = typeof context === "object" && context !== null ? (context as PhpRecord).subject : undefined
    const codes = typeof given === "object" && given !== null ? (given as PhpRecord).prerequisites : undefined
    return Array.isArray(codes) ? codes.filter((item): item is string => typeof item === "string") : []
  })()
  return {
    asignatura: safe(found.subject),
    codigo: safe(code),
    ciclo: safe(contextText(context, "subject", "cycle")),
    carrera: safe(contextText(context, "career", "name")),
    malla: safe(curriculum?.name ?? contextText(context, "curriculum", "name")),
    prerrequisitos: (live?.prerequisites ?? stored).map((item) => safe(subjectLabel(curriculum, item))),
    horas_docencia: safe(found.hours_ac),
    horas_practicas: safe(found.hours_pae),
    horas_autonomas: safe(found.hours_aa),
    horas_totales: safe(found.total_hours),
    creditos: safe(found.credits),
  }
}

const childrenOf = (node: PhpRecord): PhpRecord[] => (typeof node.content === "object" && node.content !== null ? list(node.content).map(record) : [])

const capitalized = (word: string): string => word.charAt(0).toLocaleUpperCase("es") + word.slice(1)
const inline = (text: string): string => text.replace(/\s+/gu, " ").trim()
const choicesOf = (schema: PhpRecord): PhpRecord[] => (Array.isArray(schema.oneOf) ? schema.oneOf.map(record) : [])
const blockSchema = (node: PhpRecord, definition: TemplateDefinition): PhpRecord => record(record(definition.blocks[phpString(record(node.attrs).kind)]).value)
const blockValue = (node: PhpRecord): PhpRecord => record(record(node.attrs).value)
const entriesOf = (value: unknown): unknown[] => (isPhpArray(value) ? list(value) : [])
const titleOf = (schema: PhpRecord, key: string): string => phpString(schema.title ?? "").trim() || key

function scalarText(schema: PhpRecord, value: unknown): string {
  const choices = choicesOf(schema)
  if (choices.length > 0) return phpString(choices.find((option) => option.const === value)?.title ?? "") || UNCHOSEN
  const text = typeof value === "string" || typeof value === "number" ? String(value).trim() : ""
  if (text !== "") return text
  const example = inline(phpString(schema.help ?? ""))
  return example === "" ? EMPTY_ENTRY : `${EMPTY_ENTRY} (${BOX_EXAMPLE}: ${example})`
}

function valueLines(schema: PhpRecord, value: unknown, title: string, indent: string): string[] {
  if (schema.type === "object") return Object.entries(record(schema.properties)).flatMap(([key, child]) => valueLines(record(child), record(value)[key], titleOf(record(child), key), indent))
  if (schema.type !== "array") return [`${indent}${title}: ${scalarText(schema, value)}`]
  const items = record(schema.items)
  const name = capitalized(phpString(schema.title ?? "").trim() || title)
  return entriesOf(value).flatMap((entry, index) =>
    items.type === "object" ? [`${indent}${name} ${index + 1}:`, ...valueLines(items, entry, name, `${indent}  `)] : [`${indent}${name} ${index + 1}: ${scalarText(items, entry)}`],
  )
}

function schemaWalk(schema: PhpRecord, key: string, visit: (schema: PhpRecord, key: string, entry: string | null) => void, entry: string | null = null): void {
  visit(schema, key, entry)
  if (schema.type === "object") for (const [child, nested] of Object.entries(record(schema.properties))) schemaWalk(record(nested), child, visit)
  if (schema.type === "array") schemaWalk(record(schema.items), key, visit, phpString(schema.title ?? "").trim() || key)
}

function blockText(node: PhpRecord, definition: TemplateDefinition): string {
  const schemas = Object.entries(blockSchema(node, definition))
  const choices: string[] = []
  for (const [key, schema] of schemas) {
    schemaWalk(record(schema), key, (found, name) => {
      const titles = choicesOf(found).map((option) => phpString(option.title))
      if (titles.length > 0) choices.push(`Opciones de «${titleOf(found, name)}»: ${titles.join(SAME_LINE)}`)
    })
  }
  const lines = schemas.flatMap(([key, schema]) => valueLines(record(schema), blockValue(node)[key], titleOf(record(schema), key), ""))
  return [...choices, ...lines].join("\n")
}

function blockRules(node: PhpRecord, definition: TemplateDefinition): string[] {
  const rules: string[] = []
  for (const [key, schema] of Object.entries(blockSchema(node, definition)).map(([name, found]) => [name, record(found)] as const)) {
    if (schema.type === "array") {
      const items = record(schema.items)
      const size = items.type === "string" && choicesOf(items).length === 0 && typeof items.maxLength === "number" ? ` de hasta ${items.maxLength} caracteres` : ""
      rules.push(`${capitalized(key)}: de ${Number(schema.minItems ?? 0)} a ${Number(schema.maxItems ?? 0)} entradas${size}.`)
      if (typeof schema.sameCountAs === "string") rules.push(`Debe tener tantas entradas como ${schema.sameCountAs}: la entrada N va con la N de esa lista.`)
    }
    schemaWalk(schema, key, (found, name, entry) => {
      if (typeof found.copyFrom === "string") rules.push(`«${titleOf(found, name)}» copia sola la entrada N de ${found.copyFrom} en la fila N: no se escribe aparte.`)
      const help = phpString(found.help ?? "").trim()
      if (help !== "") rules.push(entry !== null && found.title === undefined ? `Ayuda de cada ${entry}: ${help}` : `Ayuda de «${titleOf(found, name)}»: ${help}`)
    })
  }
  return rules
}

function documentBlocks(document: PhpRecord): PhpRecord[] {
  return childrenOf(document).filter((node) => node.type === "documentBlock")
}

function innerText(node: PhpRecord, rendering: Rendering): string {
  const type = node.type
  if (type === "text") return phpString(node.text ?? "")
  if (type === "hardBreak") return "\n"
  if (type === "variable") return SYSTEM_DATA
  if (type === RESPONSE_NODE) return responseVisible(node.attrs, rendering.answers) ? responseText(responseAttrs(node as unknown as DocumentNode), rendering.hours) : ""
  if (type === "documentBlock") return blockText(node, rendering.definition)
  const parts = childrenOf(node).map((child) => innerText(child, rendering))
  if (type === "tableRow") return parts.join(" | ")
  if (type === "listItem") return `• ${parts.join("\n")}`
  return parts.join(type === "paragraph" ? "" : "\n")
}

const optionCount = (count: number): string => (count === 1 ? "1 opción" : `${count} opciones`)

function choiceLimits(attrs: ResponseAttrs): string {
  if (attrs.kind === LIST_KIND) return entriesHint(attrs)
  if (!responseMany(attrs.kind)) return ""
  const { minChoices: min, maxChoices: max } = attrs
  if (min && max) return min === max ? `Elija ${optionCount(min)}` : `Elija de ${min} a ${max} opciones`
  if (min) return `Elija al menos ${optionCount(min)}`
  if (max) return `Elija como máximo ${optionCount(max)}`
  return ""
}

const joined = (parts: string[]): string => parts.filter((part) => part !== "").join(SAME_LINE)

const UNANSWERED: Record<string, string> = { [DATE_KIND]: "[fecha sin elegir]", [TIME_KIND]: "[hora sin escribir]", [LIST_KIND]: "[respuestas sin escribir]", [NUMBER_KIND]: "[número sin escribir]" }
const ONE_LINE = "En una sola línea"

function scaleText(attrs: ResponseAttrs): string {
  const { min, max, minLabel, maxLabel } = responseScale(attrs)
  return `(${[`escala de ${min} a ${max}`, minLabel === "" ? "" : `${min}: ${minLabel}`, maxLabel === "" ? "" : `${max}: ${maxLabel}`].filter((part) => part !== "").join("; ")})`
}

function responseText(attrs: ResponseAttrs, hours: PlannedHours): string {
  const help = inline(attrs.help ?? "")
  const optional = responseRequired(attrs) ? "" : OPTIONAL
  if (attrs.kind === "texto") {
    const written = responseLines(attrs).join("\n").trim()
    const below = joined([help, attrs.singleLine ? ONE_LINE : ""])
    if (written === "") {
      const shown = joined([below, optional])
      return shown === "" ? `[${WRITING_SPACE}]` : `[${WRITING_SPACE}: ${shown}]`
    }
    return below === "" ? written : `${written} (ayuda: ${below})`
  }
  if (attrs.kind === TABLE_KIND && attrs.table) return [teacherTableText(attrs.table, attrs.value, hours), joined([help, optional])].filter((part) => part !== "").join("\n")
  const options = attrs.options.map((option) => option.title).filter((title) => title !== "")
  const below = joined([help, choiceLimits(attrs), optional])
  const detail = attrs.kind === SCALE_KIND ? scaleText(attrs) : attrs.kind === NUMBER_KIND ? numberDetail(attrs) : options.length === 0 ? "" : `(opciones: ${options.join(SAME_LINE)})`
  return [responseLines(attrs).join(SAME_LINE) || (UNANSWERED[attrs.kind] ?? UNCHOSEN), detail, below === "" ? "" : `(ayuda: ${below})`]
    .filter((part) => part !== "")
    .join(" ")
}

function numberDetail({ decimals, minValue, maxValue }: ResponseAttrs): string {
  const range = numberRange(minValue, maxValue)
  return decimals ? `(número${range === "" ? "" : `${range},`} con hasta 2 decimales)` : `(número entero${range})`
}

function tidy(text: string): string {
  return text.replace(/\n{3,}/g, "\n\n").trim()
}

function answerShape(source: unknown, definition: TemplateDefinition): PhpRecord {
  return record(withoutOwnOptions(responseTemplate(normalizeFieldDocument(openShape(source), definition))))
}

function currentDocument(source: unknown, stored: unknown, content: unknown, definition: TemplateDefinition): PhpRecord | null {
  try {
    const held = writtenValue(source, stored)
    if (teacherEdits(source)) return normalizeFieldDocument(hasOwnText(held) ? held : openShape(source), definition)
    try {
      return fieldResponseNormalize(source, stored, definition, "value", content)
    } catch (error) {
      if (!(error instanceof TemplateValidationError)) throw error
      const untouched = phpEquals(normalizeFieldDocument(held, definition), normalizeFieldDocument(openShape(source), definition))
      return untouched ? answerShape(source, definition) : normalizeFieldDocument(held, definition)
    }
  } catch (error) {
    if (error instanceof TemplateValidationError) return null
    throw error
  }
}

/** Same rule as the form (`freeTextPlain`): only written text, answers, blocks and variables count, never the " | " or "• " that plainText adds. */
function hasText(node: PhpRecord, definition: TemplateDefinition): boolean {
  if (node.type === "variable") return true
  if (node.type === "text" || node.type === "documentBlock" || node.type === RESPONSE_NODE) return plainText(node, definition).trim() !== ""
  return childrenOf(node).some((child) => hasText(child, definition))
}

function careerOptions(source: SnapshotSource, field: TemplateField): CareerOptions[] {
  const bank = source.optionBank ?? []
  if (bank.length === 0) return []
  const definition = source.template.definition
  return templateOptionTargets(definition, source.template.sections)
    .filter((target) => target.id === field.key)
    .map((target) => ({ label: sendable(target.label, definition), options: optionsForTarget(bank, target.id).map((option) => sendable(option, definition)) }))
    .filter((found) => found.options.length > 0)
}

const reviewText = (text: string, definition: TemplateDefinition): string => (mentionsDisability(text) ? OMITTED : sendable(text, definition))

function fieldCorrections({ correction, template: { definition } }: SnapshotSource, field: TemplateField): FieldCorrection[] {
  const optional = (text: string | null) => (text === null ? null : reviewText(text, definition))
  return (correction?.comments ?? [])
    .filter((comment) => comment.field_key === field.key)
    .map(({ part, quote, text }) => ({ part: optional(part), quote: optional(quote), text: reviewText(text, definition) }))
}

function returnedSyllabus({ correction, template: { definition } }: SnapshotSource, fields: ReadableField[]): ReturnedSyllabus | null {
  if (!correction) return null
  const { by, note, comments } = correction
  const seen = new Set(fields.map(({ field }) => field.key))
  return { by, note: note === null ? null : reviewText(note, definition), unseen: comments.filter((comment) => !seen.has(comment.field_key)).length }
}

type Pending = { field: TemplateField; section: number }

export function assistantSnapshot(source: SnapshotSource): AssistantSnapshot {
  const { template, templates, values, allowedKeys } = source
  const definition = template.definition
  const conditions = syllabusConditions(template, fieldConditions(definition), values, templates, source.variables ?? {})
  const readable = new Set(aiReadableFields(definition, templateFields(template), allowedKeys).map((field) => field.id))
  const sectionIndex = (field: TemplateField) => template.sections.findIndex((section) => section.id === fieldSection(template, field)?.id)
  const subject = subjectData(source.academicContext, source.curriculum, definition)
  const hours = { horas_docencia: subject.horas_docencia, horas_practicas: subject.horas_practicas, horas_autonomas: subject.horas_autonomas }
  const empty: Pending[] = []
  const shown: { field: TemplateField; build: () => Omit<ReadableField, "empty" | "locked"> | null; empty: boolean }[] = []
  for (const field of templateFields(template)) {
    if (!teacherEditable(field, templates) || conditions.hidden.has(field.id)) continue
    const fieldSource = templates[field.id] ?? field.content
    const stored = values.get(field.id) ?? fieldSource
    const current = currentDocument(fieldSource, stored, field.content, definition)
    const blank = current !== null && !hasText(current, definition)
    if (blank) empty.push({ field, section: sectionIndex(field) })
    if (!readable.has(field.id) || current === null) continue
    shown.push({
      field,
      empty: blank,
      build: () => {
        if ([fieldSource, stored, current].some((candidate) => holdsDisabilityData(candidate, definition))) return null
        const setup = templates[field.id] ?? teacherTemplate(field, definition) ?? undefined
        const help = phpString(teacherHelpOf(definition, field, setup ?? field.content).help ?? "").trim()
        const sectionTitle = sendable(fieldSection(template, field)?.title ?? "", definition)
        return {
          field,
          sectionTitle,
          label: sendable(field.label.trim(), definition) || sectionTitle,
          text: sendable(tidy(innerText(current, { definition, answers: conditions.answers, hours })), definition),
          help: help === "" ? null : sendable(help, definition),
          rules: documentBlocks(current).flatMap((node) => blockRules(node, definition)).map((rule) => sendable(rule, definition)),
          options: careerOptions(source, field),
          corrections: fieldCorrections(source, field),
          missed: missedHours(current, hours),
        }
      },
    })
  }
  const first = empty.length === 0 ? -1 : Math.min(...empty.map((pending) => pending.section))
  const fields = shown.flatMap(({ field, build, empty: blank }) => {
    const built = build()
    return built === null ? [] : [{ ...built, empty: blank, locked: first >= 0 && sectionIndex(field) > first }]
  })
  return {
    ...source,
    subject,
    fields,
    firstIncomplete: first < 0 ? null : sendable(template.sections[first]?.title ?? "", definition),
    returned: returnedSyllabus(source, fields),
  }
}

export async function readAssistantSnapshot(reading: SyllabusReading, syllabus: Pick<DraftSyllabus, "id" | "state">, optionBank: OptionBankEntry[] = []): Promise<AssistantSnapshot | null> {
  const stored = await reading.templates.template()
  if (stored === null) return null
  const template = stored
  return assistantSnapshot({
    template,
    templates: profileTemplates({ template, definition: template.definition }),
    values: await reading.values(syllabus.id),
    ...(template.form !== undefined && usesSystemData(template.form) ? { variables: resolveVariables(template.definition, { identification: identificationOf(await reading.identification(syllabus.id)) }) } : {}),
    allowedKeys: await reading.allowedKeys(),
    academicContext: await reading.academicContext(syllabus.id),
    curriculum: await reading.curriculum(syllabus.id),
    documents: await reading.documents(syllabus.id),
    optionBank,
    correction: syllabus.state === RETURNED ? await reading.correction(syllabus.id) : null,
    ...(reading.instructions === undefined ? {} : { instructions: await reading.instructions() }),
  })
}

export function cleanText(text: string): string {
  return text
    .replace(/\r\n?|[\u2028\u2029]/g, "\n")
    .replace(/\t/g, " ")
    .replace(/(?!\n)[\p{Cc}\u200b\u202a-\u202e\u2066-\u2069]/gu, "")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .trim()
}
