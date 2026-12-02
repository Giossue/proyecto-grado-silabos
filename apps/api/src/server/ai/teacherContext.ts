import { optionsForTarget, type OptionBankEntry } from "@silabos/shared/lib/optionBank"
import { templateOptionTargets } from "../academic/optionBank"
import { isPhpArray, list, phpEquals, phpString, record, type PhpRecord } from "../configuration/phpValues"
import { profileTemplates } from "../configuration/subjectProfileFields"
import { fieldHelp, fieldSection, teacherEditable, templateFields, type SyllabusTemplate, type TemplateField } from "../configuration/templatePresentation"
import { fieldResponseNormalize } from "../configuration/templateRehearsal"
import { responseVisible, syllabusConditions, type Answers } from "../configuration/responseConditions"
import { hasOwnText, openShape, teacherEdits, writtenValue } from "../configuration/teacherText"
import {
  blank,
  fieldConditions,
  listTable,
  normalizeFieldDocument,
  plainText,
  RESPONSE_NODE,
  responseAnswered,
  responseLines,
  responsesEnabled,
  responseTemplate,
  TemplateValidationError,
  withoutOwnOptions,
  type TemplateDefinition,
} from "../configuration/templateRuntime"
import type { TemplateStore } from "../shared/templateStore"
import { draftDocument } from "../syllabus/draftField"
import { buildIdentification } from "../syllabus/identificationCard"
import { aiReadableFields, holdsDisabilityData } from "./readableFields"
import { subjectLabel, type Curriculum } from "./teacherCurriculum"
import type { SupportDocuments } from "./teacherDocuments"

export const SYSTEM_DATA = "[dato del sistema]"
export const OMITTED = "[contenido omitido]"
export const EMPTY_PROPOSAL = "Escriba el texto de la propuesta."
export const INVALID_PROPOSAL = "El texto de la propuesta no es válido."
export const MARKER_PROPOSAL = "La propuesta no puede incluir «[dato del sistema]» ni «[contenido omitido]». Escriba el texto sin esas marcas."
const HIDDEN_DATA_MARKER = /\[\s*(datos?\s+del\s+sistema|contenido\s+omitido)\s*\]/i

const UNFILLED = "[espacio sin llenar]"
const EMPTY_ENTRY = "[vacío]"
const UNCHOSEN = "[sin elegir]"
const PLAIN_TEXT_NODES = ["doc", "paragraph", "bulletList", "orderedList", "listItem", "text", "hardBreak"]
const PROPOSAL_CHARACTERS = 20000
const RESPONSE_CHARACTERS = 3000
const BULLET = /^\s*[-•*]\s+(.*)$/u
const NUMBERED = /^\s*\d{1,3}[.)]\s+(.*)$/u
const LEFT = { textAlign: "left" }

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
  semanas: string
}

export type SnapshotSource = {
  template: SyllabusTemplate
  templates: Record<string, PhpRecord>
  values: Map<string, unknown>
  allowedKeys: ReadonlySet<string>
  academicContext: unknown
  curriculum: Curriculum | null
  documents: SupportDocuments | null
  optionBank?: OptionBankEntry[]
}

export type SyllabusReading = {
  templates: TemplateStore
  values(syllabusId: string): Promise<Map<string, unknown>>
  academicContext(syllabusId: string): Promise<unknown>
  curriculum(syllabusId: string): Promise<Curriculum | null>
  documents(syllabusId: string): Promise<SupportDocuments | null>
  allowedKeys(templateId: string): Promise<Set<string>>
}

export type TargetKind = "campo" | "espacio" | "entrada"
export type ListEntry = { property: string; index: number; listed: boolean }
export type AssistantTarget = {
  name: string
  kind: TargetKind
  space: number | null
  path: number[]
  text: string
  maxCharacters: number | null
  entry?: ListEntry
}
export type CareerOptions = { label: string; options: string[] }
export type ReadableField = {
  field: TemplateField
  sectionTitle: string
  label: string
  document: PhpRecord
  text: string
  targets: AssistantTarget[]
  help: string | null
  rules: string[]
  options: CareerOptions[]
  empty: boolean
  locked: boolean
}
export type AssistantSnapshot = SnapshotSource & { subject: SubjectData; fields: ReadableField[]; firstIncomplete: string | null }

type Space = { path: number[]; mold: PhpRecord; node: PhpRecord }
type Rendering = { definition: TemplateDefinition; answers: Answers; markers: Map<string, string> }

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
    semanas: safe(found.teaching_weeks),
  }
}

const childrenOf = (node: PhpRecord): PhpRecord[] => (typeof node.content === "object" && node.content !== null ? list(node.content).map(record) : [])

const capitalized = (word: string): string => word.charAt(0).toLocaleUpperCase("es") + word.slice(1)
const choicesOf = (schema: PhpRecord): PhpRecord[] => (Array.isArray(schema.oneOf) ? schema.oneOf.map(record) : [])
const blockSchema = (node: PhpRecord, definition: TemplateDefinition): PhpRecord => record(record(definition.blocks[phpString(record(node.attrs).kind)]).value)
const blockValue = (node: PhpRecord): PhpRecord => record(record(node.attrs).value)
const entriesOf = (value: unknown): unknown[] => (isPhpArray(value) ? list(value) : [])
const titleOf = (schema: PhpRecord, key: string): string => phpString(schema.title ?? "").trim() || key

function scalarText(schema: PhpRecord, value: unknown): string {
  const choices = choicesOf(schema)
  if (choices.length > 0) return phpString(choices.find((option) => option.const === value)?.title ?? "") || UNCHOSEN
  const text = typeof value === "string" || typeof value === "number" ? String(value).trim() : ""
  return text === "" ? EMPTY_ENTRY : text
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
      if (titles.length > 0) choices.push(`Opciones de «${titleOf(found, name)}»: ${titles.join("; ")}`)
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

function documentBlocks(document: PhpRecord): { node: PhpRecord; path: number[] }[] {
  return childrenOf(document).flatMap((node, index) => (node.type === "documentBlock" ? [{ node, path: [index] }] : []))
}

function innerText(node: PhpRecord, rendering: Rendering, path: number[] | null): string {
  const type = node.type
  if (type === "text") return phpString(node.text ?? "")
  if (type === "hardBreak") return "\n"
  if (type === "variable") return SYSTEM_DATA
  if (type === RESPONSE_NODE) return responseVisible(node.attrs, rendering.answers) ? responseText(record(node.attrs)) : ""
  if (type === "documentBlock") return blockText(node, rendering.definition)
  const parts = childrenOf(node).map((child, index) => rendered(child, rendering, path === null ? null : [...path, index]))
  if (type === "tableRow") return parts.join(" | ")
  if (type === "listItem") return `• ${parts.join("\n")}`
  return parts.join(type === "paragraph" ? "" : "\n")
}

function responseText(attrs: PhpRecord): string {
  const chosen = responseLines(attrs).join(", ")
  const options = list(attrs.options).map((option) => phpString(record(option).title)).filter((title) => title !== "")
  return options.length === 0 ? chosen : `${chosen || UNCHOSEN} (opciones: ${options.join("; ")})`
}

function rendered(node: PhpRecord, rendering: Rendering, path: number[] | null): string {
  const text = innerText(node, rendering, path)
  const marker = path === null ? undefined : rendering.markers.get(path.join("."))
  if (marker !== undefined) return `[destino ${marker}: ${text.trim() === "" ? "vacío" : text}]`
  return node.type === RESPONSE_NODE && text === "" && responseVisible(node.attrs, rendering.answers) ? UNFILLED : text
}

function tidy(text: string): string {
  return text.replace(/\n{3,}/g, "\n\n").trim()
}

function answerShape(source: unknown, definition: TemplateDefinition): PhpRecord {
  return record(withoutOwnOptions(responseTemplate(normalizeFieldDocument(openShape(source), definition))))
}

function plainOnly(node: PhpRecord): boolean {
  return PLAIN_TEXT_NODES.includes(String(node.type)) && childrenOf(node).every(plainOnly)
}

function currentDocument(source: unknown, stored: unknown, content: unknown, definition: TemplateDefinition): { document: PhpRecord; fits: boolean } | null {
  try {
    const held = writtenValue(source, stored)
    if (teacherEdits(source)) return { document: normalizeFieldDocument(hasOwnText(held) ? held : openShape(source), definition), fits: true }
    try {
      return { document: fieldResponseNormalize(source, stored, definition, "value", content), fits: true }
    } catch (error) {
      if (!(error instanceof TemplateValidationError)) throw error
      const untouched = phpEquals(normalizeFieldDocument(held, definition), normalizeFieldDocument(openShape(source), definition))
      return untouched ? { document: answerShape(source, definition), fits: true } : { document: normalizeFieldDocument(held, definition), fits: false }
    }
  } catch (error) {
    if (error instanceof TemplateValidationError) return null
    throw error
  }
}

function writtenWhole(source: unknown, definition: TemplateDefinition): boolean {
  if (teacherEdits(source)) return true
  return responsesEnabled(definition) ? blank(answerShape(source, definition)) : plainOnly(normalizeFieldDocument(openShape(source), definition))
}

function textSpaces(mold: PhpRecord, node: PhpRecord, path: number[], inTable: boolean, answers: Answers): Space[] {
  if (mold.type === RESPONSE_NODE) {
    const attrs = record(mold.attrs)
    return attrs.kind === "texto" && !responseAnswered(attrs) && node.type === RESPONSE_NODE && responseVisible(node.attrs, answers) ? [{ path, mold, node }] : []
  }
  if (mold.type === "tableHeader" || mold.type === "documentBlock") return []
  if (blank(mold)) return mold.type === "paragraph" && node.type === "paragraph" && !inTable ? [{ path, mold, node }] : []
  const expected = childrenOf(mold)
  const actual = childrenOf(node)
  if (mold.type === "table" && listTable(mold)) while (expected.length < actual.length) expected.push(expected[expected.length - 1])
  return actual.flatMap((child, index) => (expected[index] === undefined ? [] : textSpaces(expected[index], child, [...path, index], inTable || mold.type === "table", answers)))
}

function targetsOf(key: string, source: unknown, document: PhpRecord, rendering: Omit<Rendering, "markers">): AssistantTarget[] {
  const { definition } = rendering
  const plain: Rendering = { ...rendering, markers: new Map() }
  const textOf = (node: PhpRecord) => sendable(tidy(innerText(node, plain, null)), definition)
  if (writtenWhole(source, definition)) {
    if (!plainOnly(document)) return []
    return [{ name: key, kind: "campo", space: null, path: [], text: textOf(document), maxCharacters: null }]
  }
  if (!responsesEnabled(definition)) return []
  return textSpaces(answerShape(source, definition), document, [], false, rendering.answers).map(({ path, node }, index) => ({
    name: `${key}#${index + 1}`,
    kind: "espacio",
    space: index + 1,
    path,
    text: textOf(node),
    maxCharacters: node.type === RESPONSE_NODE ? RESPONSE_CHARACTERS : null,
  }))
}

function entryTargets(document: PhpRecord, definition: TemplateDefinition, first: number): AssistantTarget[] {
  const targets: AssistantTarget[] = []
  for (const { node, path } of documentBlocks(document)) {
    for (const [property, found] of Object.entries(blockSchema(node, definition))) {
      const schema = record(found)
      const items = record(schema.items)
      if (schema.type !== "array" || items.type !== "string" || choicesOf(items).length > 0) continue
      const written = entriesOf(blockValue(node)[property])
      const name = capitalized(phpString(schema.title ?? "").trim() || property)
      for (let index = 0; index < Number(schema.maxItems ?? 0); index++) {
        const text = written[index]
        targets.push({
          name: `${name} ${index + 1}`,
          kind: "entrada",
          space: first + targets.length + 1,
          path,
          text: typeof text === "string" ? sendable(text.trim(), definition) : "",
          maxCharacters: typeof items.maxLength === "number" ? items.maxLength : null,
          entry: { property, index, listed: index <= written.length },
        })
      }
    }
  }
  return targets
}

function hasText(node: PhpRecord, definition: TemplateDefinition): boolean {
  return node.type === "variable" || plainText(node, definition).trim() !== "" || childrenOf(node).some((child) => hasText(child, definition))
}

function careerOptions(source: SnapshotSource, field: TemplateField): CareerOptions[] {
  const bank = source.optionBank ?? []
  if (bank.length === 0) return []
  const definition = source.template.definition
  return templateOptionTargets(definition, source.template.sections)
    .filter((target) => target.id === field.key || target.id.startsWith(`${field.key}/`))
    .map((target) => ({ label: sendable(target.label, definition), options: optionsForTarget(bank, target.id).map((option) => sendable(option, definition)) }))
    .filter((found) => found.options.length > 0)
}

type Pending = { field: TemplateField; section: number }

export function assistantSnapshot(source: SnapshotSource): AssistantSnapshot {
  const { template, templates, values, allowedKeys } = source
  const definition = template.definition
  const conditions = syllabusConditions(template, fieldConditions(definition), values, templates)
  const readable = new Set(aiReadableFields(definition, templateFields(template), allowedKeys).map((field) => field.id))
  const help = fieldHelp(definition)
  const sectionIndex = (field: TemplateField) => template.sections.findIndex((section) => section.id === fieldSection(template, field)?.id)
  const empty: Pending[] = []
  const shown: { field: TemplateField; build: () => Omit<ReadableField, "empty" | "locked"> | null; empty: boolean }[] = []
  for (const field of templateFields(template)) {
    if (!teacherEditable(field, templates) || conditions.hidden.has(field.id)) continue
    const fieldSource = templates[field.id] ?? field.content
    const stored = values.get(field.id) ?? fieldSource
    const current = currentDocument(fieldSource, stored, field.content, definition)
    const blank = current !== null && !hasText(current.document, definition)
    if (blank) empty.push({ field, section: sectionIndex(field) })
    if (!readable.has(field.id) || current === null) continue
    shown.push({
      field,
      empty: blank,
      build: () => {
        if ([fieldSource, stored, current.document].some((candidate) => holdsDisabilityData(candidate, definition))) return null
        const base = { definition, answers: conditions.answers }
        const spaces = current.fits ? targetsOf(field.key, fieldSource, current.document, base) : []
        const targets = current.fits ? [...spaces, ...entryTargets(current.document, definition, spaces.length)] : []
        const markers = new Map(targets.filter((target) => target.kind === "espacio").map((target) => [target.path.join("."), target.name]))
        const sectionTitle = sendable(fieldSection(template, field)?.title ?? "", definition)
        const fieldHelpText = help[field.key] === undefined ? null : sendable(help[field.key].trim(), definition)
        return {
          field,
          sectionTitle,
          label: sendable(field.label.trim(), definition) || sectionTitle,
          document: current.document,
          text: sendable(tidy(rendered(current.document, { ...base, markers }, [])), definition),
          targets,
          help: fieldHelpText,
          rules: documentBlocks(current.document).flatMap(({ node }) => blockRules(node, definition)).map((rule) => sendable(rule, definition)),
          options: careerOptions(source, field),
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
    subject: subjectData(source.academicContext, source.curriculum, definition),
    fields,
    firstIncomplete: first < 0 ? null : sendable(template.sections[first]?.title ?? "", definition),
  }
}

export async function readAssistantSnapshot(reading: SyllabusReading, syllabus: { id: string; subjectId: string }, optionBank: OptionBankEntry[] = []): Promise<AssistantSnapshot | null> {
  const template = await reading.templates.template()
  if (template === null) return null
  return assistantSnapshot({
    template,
    templates: await profileTemplates({ template, definition: template.definition, store: reading.templates }, syllabus.subjectId),
    values: await reading.values(syllabus.id),
    allowedKeys: await reading.allowedKeys(template.id),
    academicContext: await reading.academicContext(syllabus.id),
    curriculum: await reading.curriculum(syllabus.id),
    documents: await reading.documents(syllabus.id),
    optionBank,
  })
}

export function proposalText(text: string): string {
  return text
    .replace(/\r\n?|[\u2028\u2029]/g, "\n")
    .replace(/\t/g, " ")
    .replace(/(?!\n)[\p{Cc}\u200b\u202a-\u202e\u2066-\u2069]/gu, "")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .trim()
}

const paragraphOf = (text: string): PhpRecord => ({ type: "paragraph", attrs: LEFT, content: [{ type: "text", text }] })

function textBlocks(text: string): PhpRecord[] {
  const blocks: PhpRecord[] = []
  for (const line of text.split("\n")) {
    if (line.trim() === "") continue
    const bullet = BULLET.exec(line)
    const numbered = bullet === null ? NUMBERED.exec(line) : null
    const kind = bullet !== null ? "bulletList" : numbered !== null ? "orderedList" : null
    if (kind === null) {
      blocks.push(paragraphOf(line.trim()))
      continue
    }
    const item = { type: "listItem", content: [paragraphOf((bullet ?? (numbered as RegExpExecArray))[1].trim())] }
    const last = blocks[blocks.length - 1]
    if (last?.type === kind) (last.content as PhpRecord[]).push(item)
    else blocks.push({ type: kind, content: [item] })
  }
  return blocks
}

function lines(text: string): PhpRecord[] {
  return text.split("\n").flatMap((line, index) => [...(index > 0 ? [{ type: "hardBreak" }] : []), ...(line === "" ? [] : [{ type: "text", text: line }])])
}

function replacedAt(node: PhpRecord, path: number[], change: (found: PhpRecord) => PhpRecord): PhpRecord {
  if (path.length === 0) return change(node)
  const [head, ...rest] = path
  return { ...node, content: childrenOf(node).map((child, index) => (index === head ? replacedAt(child, rest, change) : child)) }
}

export function applyToTarget(snapshot: AssistantSnapshot, readable: ReadableField, target: AssistantTarget, text: string): { value: PhpRecord } | { problem: string } {
  const definition = snapshot.template.definition
  const written = proposalText(text)
  if (written === "") return { problem: EMPTY_PROPOSAL }
  if (HIDDEN_DATA_MARKER.test(written)) return { problem: MARKER_PROPOSAL }
  if ([...written].length > PROPOSAL_CHARACTERS || holdsDisabilityData(written, definition)) return { problem: INVALID_PROPOSAL }
  if (target.kind === "entrada" && target.entry !== undefined) {
    const { property, index } = target.entry
    if (target.maxCharacters !== null && [...written].length > target.maxCharacters) return { problem: `Escriba hasta ${target.maxCharacters} caracteres en ${target.name}.` }
    return {
      value: replacedAt(readable.document, target.path, (node) => {
        const attrs = record(node.attrs)
        const entries = entriesOf(record(attrs.value)[property]).map((entry) => (typeof entry === "string" ? entry : ""))
        while (entries.length < index) entries.push("")
        entries[index] = written
        return { ...node, attrs: { ...attrs, value: { ...record(attrs.value), [property]: entries } } }
      }),
    }
  }
  const value =
    target.kind === "campo"
      ? { type: "doc", content: textBlocks(written) }
      : replacedAt(readable.document, target.path, (node) =>
          node.type === RESPONSE_NODE ? { ...node, attrs: { ...record(node.attrs), value: written } } : { ...node, content: lines(written) },
        )
  const { field } = readable
  try {
    return { value: draftDocument(field, snapshot.templates[field.id], value, definition) }
  } catch (error) {
    if (error instanceof TemplateValidationError) return { problem: Object.values(error.errors).flat()[0] ?? INVALID_PROPOSAL }
    throw error
  }
}
