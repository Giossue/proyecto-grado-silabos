import { defineBlock, given, isInt, pcreMatch, schemaOptionTitle } from "./blockDefinition"
import { documentFromHtml } from "./documentHtml"
import { isList, isPhpArray, isRecord, list, phpCount, phpIdentical, phpIntCast, phpString, phpToBool, record, type PhpRecord } from "./phpValues"
import { schemaDigits, TemplateValidationError, type TemplateDefinition } from "./templateRuntime"
import { definitionError } from "./templateStyle"

export { COLUMN_TYPES } from "@silabos/shared/schemas/template"
const LEGACY_HEADER_STYLE = "background:#C3D4EA;font-weight:bold"
const JSON_POINTER = "Para cambiarla use la pestaña «Código»."
const KEY = /^[a-z][a-z0-9_]{0,40}$/
const UNSUPPORTED_PIECES = "El diseño usa piezas que este editor no maneja (celdas combinadas, totales, contadores, condiciones o filas extra). "

const TRANSLITERATION: Record<string, string> = {
  ß: "ss", æ: "ae", Æ: "AE", œ: "oe", Œ: "OE", ø: "o", Ø: "O", ł: "l", Ł: "L", đ: "d", Đ: "D", ħ: "h", Ħ: "H", ı: "i", ŉ: "n", ĳ: "ij", Ĳ: "IJ",
  ŀ: "l", Ŀ: "L", ſ: "s", þ: "th", Þ: "TH", ð: "d", Ð: "D", ﬀ: "ff", ﬁ: "fi", ﬂ: "fl", ﬃ: "ffi", ﬄ: "ffl", ﬅ: "st", ﬆ: "st", º: "o", ª: "a",
  "¹": "1", "²": "2", "³": "3",
}

export type TableDesign = { design: PhpRecord | null; reason: string | null }

function ascii(text: string): string {
  return [...text.normalize("NFD")]
    .map((character) => TRANSLITERATION[character] ?? character)
    .join("")
    .replace(/[\u00A0\u1680\u2000-\u200B\u2028\u2029\u202F\u205F\u3000]/g, " ")
    .replace(/[^\x00-\x7F]/g, "")
}

function slug(title: string): string {
  return ascii(title)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .replace(/-+/g, "_")
    .replace(/@/g, "_at_")
    .toLowerCase()
    .replace(/[^_A-Za-z0-9\s]+/g, "")
    .replace(/[_\s]+/g, "_")
    .replace(/^_+|_+$/g, "")
}

export function tableKey(name: string, fallback: string, used: unknown[]): string {
  let base = slug(name).replace(/^[0-9_]+/, "").slice(0, 36)
  if (base === "" || !pcreMatch(KEY, base)) base = fallback
  let key = base
  for (let number = 2; used.includes(key); number++) key = `${base}_${number}`
  return key
}

function multiple(decimals: number): number {
  return decimals <= 0 ? 1 : Number((10 ** -decimals).toFixed(decimals))
}

function canonical(value: unknown): unknown {
  if (!isPhpArray(value)) return value
  if (isList(value)) return value.map(canonical)
  const sorted = Object.keys(value).sort((left, right) => (left < right ? -1 : left > right ? 1 : 0))
  return Object.fromEntries(sorted.map((key) => [key, canonical(value[key])]))
}

const LAYOUT_ONLY = ["width", "required", "catalog", "option_columns", "heading"]
const CIRCLE = "círculo"

function signature(column: PhpRecord): unknown {
  return canonical(Object.fromEntries(Object.entries(column).filter(([key]) => !LAYOUT_ONLY.includes(key))))
}

function savedSignature(saved: unknown): unknown {
  const raw = given(saved, "signature")
  return canonical(isPhpArray(raw) ? raw : [])
}

function columnSchema(column: PhpRecord, index: number): PhpRecord {
  const base = { type: column.type === "number" ? "number" : "string", title: column.title }
  if (column.type === "choice") return { ...base, oneOf: list(given(column, "options") ?? []).map((option) => ({ const: given(option, "value"), title: given(option, "label") })), ...(given(column, "display") === CIRCLE ? { display: CIRCLE } : {}) }
  if (column.type === "number") return { ...base, maximum: given(column, "maximum") ?? 999.99, multipleOf: multiple(phpIntCast(given(column, "decimals") ?? 2)) }
  if (column.type === "text") return { ...base, maxLength: given(column, "max_length") ?? 1000, multiline: phpToBool(given(column, "multiline") ?? false) }
  throw new TemplateValidationError({ [`columns.${index}.type`]: ["Elija el tipo de la columna."] })
}

function withSavedMessage(schema: PhpRecord, saved: unknown, column: PhpRecord): PhpRecord {
  const message = given(saved, "message")
  if (isPhpArray(saved) && phpIdentical(savedSignature(saved), signature(column)) && typeof message === "string") schema.errorMessage = message
  return schema
}

function columnOf(key: string, schema: PhpRecord): PhpRecord {
  const column: PhpRecord = { key, title: given(schema, "title") ?? key }
  if (schema.type === "string" && given(schema, "oneOf") !== null) {
    return { ...column, type: "choice", options: list(schema.oneOf).map((option) => ({ value: given(option, "const"), label: given(option, "title") })), ...(given(schema, "display") !== null ? { display: schema.display } : {}) }
  }
  if (schema.type === "number") return { ...column, type: "number", maximum: schema.maximum, decimals: schemaDigits(schema)[1] }
  return { ...column, type: "text", max_length: schema.maxLength, multiline: given(schema, "multiline") ?? false }
}

function requiredColumn(rule: unknown, listKey: string): string | null {
  if (!isPhpArray(rule)) throw new Error("RepeatableTable::requiredColumn(): Argument #1 ($rule) must be of type array")
  const checks = given(rule, "checks")
  if (given(rule, "on") !== "submit" || !isPhpArray(checks) || phpCount(checks) !== 1) return null
  const check = given(checks, "0")
  if (!isPhpArray(check)) throw new Error("array_keys(): Argument #1 ($array) must be of type array")
  const extra = Object.keys(check).filter((key) => key !== "filled" && key !== "equals" && key !== "label")
  const filled = given(check, "filled")
  if (extra.length > 0 || !phpIdentical(given(check, "equals"), { count: listKey }) || typeof filled !== "string") return null
  const escaped = listKey.replace(/[.\\+*?[^\]$(){}=!<>|:\-#/]/g, "\\$&")
  return pcreMatch(new RegExp(`^${escaped}\\.\\*\\.([a-z][a-z0-9_]*)$`), filled)?.[1] ?? null
}

function tableRules(design: PhpRecord, extras: PhpRecord): unknown[] {
  const listKey = phpString(design.list)
  const required = new Map<string, PhpRecord>()
  for (const column of list(design.columns)) {
    if (phpToBool(given(column, "required") ?? false)) required.set(phpString(given(column, "key")), record(column))
  }
  const rules: unknown[] = []
  const covered = new Set<string>()
  for (const rule of isPhpArray(extras.rules) ? list(extras.rules) : []) {
    const column = isPhpArray(rule) ? requiredColumn(rule, listKey) : null
    if (column !== null) {
      if (required.has(column) && !covered.has(column)) {
        rules.push(rule)
        covered.add(column)
      }
      continue
    }
    rules.push(rule)
  }
  const codes = rules.map((rule) => {
    if (!isPhpArray(rule)) throw new Error("RepeatableTable::rules(): Argument #1 ($rule) must be of type array")
    return given(rule, "code")
  })
  for (const [key, column] of required) {
    if (covered.has(key)) continue
    const code = tableKey(`${key} obligatoria`, "columna_obligatoria", codes.filter((item) => typeof item === "string"))
    codes.push(code)
    const title = phpString(column.title)
    rules.push({
      code,
      on: "submit",
      message: `Llene «${title}» en cada ${design.item !== "" ? phpString(design.item) : "fila"}: {detail}.`,
      checks: [{ label: [...title].slice(0, 60).join(""), filled: `${listKey}.*.${key}`, equals: { count: listKey } }],
    })
  }
  return rules
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&apos;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

const HEADER_KEYS = ["background", "color", "size", "bold"]

function headerStyle(design: PhpRecord): PhpRecord | null {
  const header = given(design, "header")
  if (!isPhpArray(header)) return null
  const style = Object.fromEntries(HEADER_KEYS.map((key) => [key, given(header, key)]))
  return Object.values(style).every((value) => value === null) ? null : style
}

function headerAttribute(header: PhpRecord | null, legacyHeaders: boolean): string {
  if (header === null) return legacyHeaders ? ` style="${LEGACY_HEADER_STYLE}"` : ""
  const style: string[] = []
  if (typeof header.background === "string") style.push(`background:${header.background}`)
  if (typeof header.color === "string") style.push(`color:${header.color}`)
  if (header.bold !== null) style.push(`font-weight:${phpToBool(header.bold) ? "bold" : "normal"}`)
  return style.length === 0 ? "" : ` style="${escapeHtml(style.join(";"))}"`
}

function optionColumns(column: PhpRecord): boolean {
  return column.type === "choice" && phpToBool(given(column, "option_columns") ?? false) && isPhpArray(column.options) && phpCount(column.options) > 0
}

function headingOf(column: PhpRecord): string {
  const heading = given(column, "heading")
  return typeof heading === "string" && heading.trim() !== "" ? heading : phpString(column.title)
}

function tableLayout(design: PhpRecord, legacyHeaders = false): string[] {
  const style = headerAttribute(headerStyle(design), legacyHeaders)
  const columns = list(design.columns).map(record)
  const grouped = columns.some(optionColumns)
  let headers = ""
  let options = ""
  let cells = ""
  for (const column of columns) {
    const width = isInt(column.width) ? ` data-width="${column.width}"` : ""
    const key = phpString(column.key)
    if (optionColumns(column)) {
      const choices = list(column.options)
      headers += `<th colspan="${choices.length}"${style}>${escapeHtml(headingOf(column))}</th>`
      for (const option of choices) {
        options += `<th${width}${style}>${escapeHtml(phpString(given(option, "label")))}</th>`
        cells += `<td${width}><span data-slot='{"value":"${key}","option":"${phpString(given(option, "value"))}"}'></span></td>`
      }
      continue
    }
    headers += `<th${grouped ? ' rowspan="2"' : ""}${width}${style}>${escapeHtml(phpString(column.title))}</th>`
    cells += `<td${width}><span data-slot='{"value":"${key}"}'></span></td>`
  }
  const band = typeof design.band === "string" && design.band !== "" ? ` data-band="${design.band.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#039;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}"` : ""
  return ["<table>", `<tr>${headers}</tr>`, ...(grouped ? [`<tr>${options}</tr>`] : []), `<tr data-repeat='{"value":"${phpString(design.list)}"}'${band}>${cells}</tr>`, "</table>"]
}

function sizedHeaders(lines: string[], sizes: unknown[]): unknown[] {
  const sized = (node: unknown, size: unknown): unknown => {
    if (!isRecord(node)) return node
    if (node.type === "text") return { ...node, marks: [...list(given(node, "marks") ?? []), { type: "textStyle", attrs: { fontSize: size } }] }
    return isList(node.content) ? { ...node, content: node.content.map((child) => sized(child, size)) } : node
  }
  return list(documentFromHtml(lines, true).content).map((table) => {
    const rows = list(given(table, "content") ?? [])
    return { ...record(table), content: rows.map((row, index) => (index < sizes.length && sizes[index] !== null ? sized(row, sizes[index]) : row)) }
  })
}

function rowsLayout(design: PhpRecord, legacyHeaders: boolean): unknown[] {
  const lines = tableLayout(design, legacyHeaders)
  const size = given(headerStyle(design), "size")
  const sizes = list(design.columns).some((column) => optionColumns(record(column))) ? [size, given(given(design, "header"), "sub_size") ?? size] : [size]
  return sizes.every((value) => value === null) ? lines : sizedHeaders(lines, sizes)
}

function columnCatalog(design: PhpRecord, extras: PhpRecord): PhpRecord {
  const map: PhpRecord = {}
  for (const raw of list(design.columns)) {
    const field = given(raw, "catalog")
    if (given(raw, "type") === "text" && typeof field === "string" && field !== "") map[field] = given(raw, "key")
  }
  if (Object.keys(map).length > 0) return { catalog: { list: design.list, map } }
  return isPhpArray(extras.catalog) ? { catalog: extras.catalog } : {}
}

const ENTRIES = "entries"

function hasEntries(design: PhpRecord): boolean {
  return given(design, "shape") === ENTRIES
}

function sameCount(design: PhpRecord): PhpRecord {
  const target = given(design, "same_count_as")
  return typeof target === "string" && target !== "" ? { sameCountAs: target } : {}
}

function entrySchema(design: PhpRecord, extras: PhpRecord): PhpRecord {
  const entry = isPhpArray(design.entry) ? record(design.entry) : {}
  const maxLength = given(entry, "max_length") ?? 1000
  const help = given(entry, "help")
  const schema: PhpRecord = { type: "string", maxLength, multiline: phpToBool(given(entry, "multiline") ?? false), ...(typeof help === "string" && help !== "" ? { help } : {}) }
  const saved = isPhpArray(extras.entry_error) ? extras.entry_error : null
  const message = given(saved, "message")
  if (saved !== null && phpIdentical(savedSignature(saved), canonical([maxLength])) && typeof message === "string") schema.errorMessage = message
  return schema
}

function listLayout(design: PhpRecord): PhpRecord[] {
  const listKey = phpString(design.list)
  const alias = tableKey(phpString(design.item ?? ""), "entrada", [listKey])
  const paragraph = { type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "slot", attrs: { item: alias } }] }
  const bullets = { type: "bulletList", attrs: { when: { item: alias, empty: false } }, content: [{ type: "listItem", content: [paragraph] }] }
  return [{ type: "group", attrs: { repeat: { value: listKey, as: alias } }, content: [bullets] }]
}

const FIXED = "fixed"

function hasFixed(design: PhpRecord): boolean {
  return given(design, "shape") === FIXED
}

const QUESTIONS = "preguntas"

function inlineOf(piece: unknown, marks: PhpRecord, group: string): unknown[] {
  const variable = given(piece, "variable")
  if (typeof variable === "string" && variable !== "") return [{ type: "variable", attrs: { id: variable }, ...marks }]
  const question = given(piece, "question")
  if (typeof question === "string" && question !== "") {
    const option = given(piece, "option")
    return [{ type: "slot", attrs: { value: `${group}.${question}`, ...(typeof option === "string" && option !== "" ? { option } : {}) } }]
  }
  const text = given(piece, "text")
  return typeof text === "string" && text !== "" ? [{ type: "text", text, ...marks }] : []
}

function fixedInline(cell: PhpRecord, group: string): unknown[] {
  const size = given(cell, "size")
  const marks = size !== null ? { marks: [{ type: "textStyle", attrs: { fontSize: size } }] } : {}
  const parts = given(cell, "parts")
  return (isPhpArray(parts) ? list(parts) : [cell]).flatMap((piece) => inlineOf(piece, marks, group))
}

function fixedCell(raw: unknown, group: string): PhpRecord {
  const cell = isPhpArray(raw) ? record(raw) : {}
  const width = given(cell, "width")
  const inline = fixedInline(cell, group)
  return {
    type: phpToBool(given(cell, "header") ?? false) ? "tableHeader" : "tableCell",
    attrs: {
      colspan: given(cell, "colspan") ?? 1,
      rowspan: given(cell, "rowspan") ?? 1,
      colwidth: isPhpArray(width) ? list(width) : null,
      backgroundColor: given(cell, "background"),
      textColor: given(cell, "color"),
      textAlign: given(cell, "align"),
      bold: given(cell, "bold"),
      italic: null,
      borderStyle: null,
    },
    content: [{ type: "paragraph", attrs: { textAlign: "left" }, ...(inline.length > 0 ? { content: inline } : {}) }],
  }
}

function fixedLayout(design: PhpRecord): PhpRecord[] {
  const group = phpString(given(design, "group") ?? "")
  return list(given(design, "tables") ?? []).map((raw) => {
    const when = given(raw, "when")
    const rows = list(given(raw, "rows") ?? []).map((row) => ({ type: "tableRow", content: list(given(row, "cells") ?? []).map((cell) => fixedCell(cell, group)) }))
    return { type: "table", ...(isPhpArray(when) ? { attrs: { when } } : {}), content: rows }
  })
}

function fixedQuestions(value: unknown): { group: string; fields: PhpRecord } | null {
  if (!isPhpArray(value) || phpCount(value) !== 1) return null
  const group = Object.keys(record(value))[0]!
  const schema = given(value, group)
  const fields = given(schema, "properties")
  if (given(schema, "type") !== "object" || !isPhpArray(fields) || phpCount(fields) === 0) return null
  const plain = list(fields).every((field) => {
    const keep = given(field, "keep_if")
    return ["string", "number"].includes(phpString(given(field, "type"))) && (keep === null || (isPhpArray(keep) && Object.keys(record(keep)).join(",") === "value,equals"))
  })
  return plain ? { group, fields: record(fields) } : null
}

function partOf(node: unknown, group: string): PhpRecord {
  const type = given(node, "type")
  const attrs = given(node, "attrs")
  if (type === "variable") return { variable: given(attrs, "id") }
  if (type !== "slot") return { text: phpString(given(node, "text") ?? "") }
  const path = phpString(given(attrs, "value") ?? "")
  const option = given(attrs, "option")
  return { question: path.startsWith(`${group}.`) ? path.slice(group.length + 1) : path, ...(option !== null ? { option } : {}) }
}

function fixedCellDesign(cell: unknown, group: string): PhpRecord {
  const attrs = given(cell, "attrs")
  const nodes = cellTexts(cell)
  const design: PhpRecord = nodes.length > 1 ? { parts: nodes.map((node) => partOf(node, group)) } : partOf(nodes[0] ?? { type: "text", text: "" }, group)
  if (given(cell, "type") === "tableHeader") design.header = true
  const colspan = given(attrs, "colspan") ?? 1
  const rowspan = given(attrs, "rowspan") ?? 1
  if (colspan !== 1) design.colspan = colspan
  if (rowspan !== 1) design.rowspan = rowspan
  const named: [string, string][] = [["colwidth", "width"], ["backgroundColor", "background"], ["textColor", "color"], ["textAlign", "align"], ["bold", "bold"]]
  for (const [from, to] of named) {
    const value = given(attrs, from)
    if (value !== null) design[to] = value
  }
  const size = fontSize(cell)
  if (size !== null) design.size = size
  return design
}

function extractFixed(kind: string, definition: PhpRecord): PhpRecord {
  const questions = fixedQuestions(given(definition, "value"))
  const group = questions?.group ?? ""
  const tables = list(given(definition, "layout") ?? []).map((table) => ({
    when: given(given(table, "attrs"), "when"),
    rows: list(given(table, "content") ?? []).map((row) => ({ cells: list(given(row, "content") ?? []).map((cell) => fixedCellDesign(cell, group)) })),
  }))
  const design: PhpRecord = { kind, label: definition.label, shape: FIXED, tables, columns: [] }
  if (questions === null) return design
  const errors: PhpRecord = {}
  const items = Object.entries(questions.fields).map(([key, raw]) => {
    const schema = record(raw)
    const keep = given(schema, "keep_if")
    const question = { ...columnOf(key, schema), ...(keep !== null ? { show_if: { question: given(keep, "value"), equals: given(keep, "equals") } } : {}) }
    if (given(schema, "errorMessage") !== null) errors[key] = { message: schema.errorMessage, signature: signature(question) }
    return question
  })
  return { ...design, group, questions: items, ...(Object.keys(errors).length > 0 ? { extras: { question_errors: errors } } : {}) }
}

function fixedValue(design: PhpRecord, extras: PhpRecord): unknown {
  const questions = list(given(design, "questions") ?? [])
  if (questions.length === 0) return []
  const saved = isPhpArray(extras.question_errors) ? extras.question_errors : []
  const properties: PhpRecord = {}
  questions.forEach((raw, index) => {
    const question = record(raw)
    const show = given(question, "show_if")
    const key = phpString(question.key)
    properties[key] = { ...withSavedMessage(columnSchema(question, index), given(saved, key), question), ...(isPhpArray(show) ? { keep_if: { value: given(show, "question"), equals: given(show, "equals") } } : {}) }
  })
  return { [phpString(design.group)]: { type: "object", properties } }
}

export function drawnLayout(listKey: string, columns: { key: string; title: string }[]): string[] {
  return tableLayout({ list: listKey, columns, band: null })
}

export function buildTable(raw: PhpRecord, legacyHeaders = false): PhpRecord {
  const design = designWithKeys(raw)
  const extras = isPhpArray(design.extras) ? record(design.extras) : {}
  if (hasFixed(design)) return { label: design.label, value: fixedValue(design, extras), rules: [], layout: fixedLayout(design) }
  const listKey = phpString(design.list)
  const columnErrors = isPhpArray(extras.column_errors) ? extras.column_errors : []
  const entries = hasEntries(design)
  const properties: PhpRecord = {}
  if (!entries) list(design.columns).forEach((raw, index) => {
    const column = record(raw)
    properties[phpString(column.key)] = withSavedMessage(columnSchema(column, index), given(columnErrors, phpString(column.key)), column)
  })
  const array: PhpRecord = { type: "array", minItems: design.min, maxItems: design.max, initial: design.initial, title: design.item }
  const listError = isPhpArray(extras.list_error) ? extras.list_error : null
  const listMessage = given(listError, "message")
  if (listError !== null && phpIdentical(savedSignature(listError), canonical([design.min, design.max, design.item])) && typeof listMessage === "string") array.errorMessage = listMessage
  array.items = entries ? entrySchema(design, extras) : { type: "object", properties }
  Object.assign(array, sameCount(design))
  return {
    label: design.label,
    value: { [listKey]: array },
    rules: tableRules(design, extras),
    ...(entries ? (isPhpArray(extras.catalog) ? { catalog: extras.catalog } : {}) : columnCatalog(design, extras)),
    layout: entries ? listLayout(design) : rowsLayout(design, legacyHeaders),
  }
}

function withKeys(columns: unknown[], fallback: string): unknown[] {
  const used: unknown[] = []
  for (const column of columns) {
    const key = given(column, "key")
    if (typeof key === "string" && key !== "") used.push(key)
  }
  return columns.map((column) => {
    const current = record(column)
    const key = given(current, "key")
    if (typeof key !== "string" || key === "") {
      const generated = tableKey(phpString(given(current, "title") ?? ""), fallback, used)
      used.push(generated)
      current.key = generated
    }
    if (given(current, "type") === "choice") {
      const values: unknown[] = []
      if (isPhpArray(current.options)) current.options = list(current.options).map((raw) => {
        const option: PhpRecord = { ...record(raw) }
        const value = given(option, "value")
        if (typeof value !== "string" || value === "") option.value = tableKey(phpString(given(option, "label") ?? ""), "opcion", values)
        values.push(option.value)
        return option
      })
    }
    return current
  })
}

export function designWithKeys(raw: PhpRecord, taken: string[] = []): PhpRecord {
  const design: PhpRecord = { ...raw }
  const columns = list(raw.columns).map((column) => (isRecord(column) ? { ...column } : column))
  design.columns = withKeys(columns, "columna")
  const questions = list(given(raw, "questions") ?? [])
  if (questions.length > 0) {
    design.questions = withKeys(questions.map((question) => (isRecord(question) ? { ...question } : question)), "pregunta")
    if (typeof design.group !== "string" || design.group === "") design.group = QUESTIONS
  }
  if (!hasFixed(design) && (typeof design.list !== "string" || design.list === "")) design.list = hasEntries(design) ? "entradas" : "filas"
  if (typeof design.kind !== "string" || design.kind === "") design.kind = tableKey(`tabla ${phpString(design.label ?? "")}`, "tabla", taken)
  return design
}

function fixedTable(definition: PhpRecord): boolean {
  const value = given(definition, "value") ?? []
  if (isPhpArray(value) && phpCount(value) === 0) return true
  const layout = given(definition, "layout") ?? []
  const tables = isPhpArray(layout) && phpCount(layout) > 0 && list(layout).every((node) => given(node, "type") === "table")
  return tables && fixedQuestions(value) !== null && phpCount(given(definition, "rules") ?? []) === 0 && given(definition, "catalog") === null
}

function unsupported(definition: PhpRecord): string | null {
  const props = given(definition, "props") ?? []
  if (!(isPhpArray(props) && phpCount(props) === 0)) return "La tabla usa propiedades que se llenan en cada aparición."
  const value = given(definition, "value") ?? []
  if (fixedTable(definition)) {
    const layout = given(definition, "layout") ?? []
    const tables = isPhpArray(layout) && phpCount(layout) > 0 && list(layout).every((node) => given(node, "type") === "table")
    return tables && phpCount(given(definition, "rules") ?? []) === 0 && given(definition, "catalog") === null ? null : "No tiene datos que llene el docente y no es solo una tabla fija."
  }
  const only = phpCount(value) === 1 ? list(value)[0] : null
  const items = given(only, "items")
  const entries = given(items, "type") === "string" && given(items, "oneOf") === null
  if (!isPhpArray(only) || given(only, "type") !== "array" || (given(items, "type") !== "object" && !entries)) return "No es una sola lista de filas."
  if (given(only, "keep_if") !== null) return "La lista usa condiciones."
  if (entries) {
    if (given(items, "keep_if") !== null) return "Una entrada usa condiciones."
    if (given(items, "minLength") !== null) return "Una entrada usa un mínimo de caracteres."
    return null
  }
  for (const schema of list(given(given(only, "items"), "properties") ?? [])) {
    const type = given(schema, "type")
    if (type !== "string" && type !== "number") return "Tiene listas o grupos dentro de cada fila."
    if (given(schema, "keep_if") !== null) return "Una columna usa condiciones."
    if (given(schema, "minLength") !== null) return "Una columna usa un mínimo de caracteres."
  }
  return null
}

function widths(layout: unknown, listKey: string): Map<string, number> {
  const found = new Map<string, number>()
  for (const row of list(given(given(layout, "0"), "content") ?? [])) {
    if (given(given(given(row, "attrs"), "repeat"), "value") !== listKey) continue
    for (const cell of list(given(row, "content") ?? [])) {
      const slot = given(given(given(given(given(given(cell, "content"), "0"), "content"), "0"), "attrs"), "value")
      const width = given(given(given(cell, "attrs"), "colwidth"), "0")
      if (typeof slot === "string" && isInt(width)) found.set(slot, width)
    }
  }
  return found
}

function band(layout: unknown): string | null {
  for (const row of list(given(given(layout, "0"), "content") ?? [])) {
    if (given(given(row, "attrs"), "repeat") !== null) {
      const value = given(given(row, "attrs"), "band")
      return typeof value === "string" ? value : null
    }
  }
  return null
}

function cellTexts(cell: unknown): unknown[] {
  return list(given(given(given(cell, "content"), "0"), "content") ?? [])
}

function cellText(cell: unknown): string {
  return cellTexts(cell).map((node) => given(node, "text")).filter((text) => typeof text === "string").join("")
}

function fontSize(cell: unknown): unknown {
  return cellTexts(cell).flatMap((node) => list(given(node, "marks") ?? [])).map((mark) => given(given(mark, "attrs"), "fontSize")).find((value) => value !== null) ?? null
}

function headerRows(layout: unknown): unknown[] {
  const rows: unknown[] = []
  for (const row of list(given(given(layout, "0"), "content") ?? [])) {
    if (given(given(row, "attrs"), "repeat") !== null || given(given(given(row, "content"), "0"), "type") !== "tableHeader") break
    rows.push(row)
  }
  return rows
}

function header(layout: unknown): PhpRecord {
  const [first, second] = headerRows(layout)
  if (first === undefined) return {}
  const cell = given(given(first, "content"), "0")
  const attrs = given(cell, "attrs")
  const size = fontSize(cell)
  const subSize = second === undefined ? null : fontSize(given(given(second, "content"), "0"))
  const sub = subSize !== null && subSize !== size ? { sub_size: subSize } : {}
  const style: PhpRecord = { background: given(attrs, "backgroundColor"), color: given(attrs, "textColor"), size, bold: given(attrs, "bold") }
  const legacy = style.background === "#C3D4EA" && style.color === null && size === null && style.bold === true && subSize === null
  return legacy || (Object.values(style).every((value) => value === null) && subSize === null) ? {} : { header: { ...style, ...sub } }
}

function optionSlots(layout: unknown, listKey: string): Map<string, unknown[]> {
  const found = new Map<string, unknown[]>()
  for (const row of list(given(given(layout, "0"), "content") ?? [])) {
    if (given(given(given(row, "attrs"), "repeat"), "value") !== listKey) continue
    for (const cell of list(given(row, "content") ?? [])) {
      const attrs = given(given(given(given(cell, "content"), "0"), "content"), "0")
      const slot = given(given(attrs, "attrs"), "value")
      const option = given(given(attrs, "attrs"), "option")
      if (typeof slot === "string" && option !== null) found.set(slot, [...(found.get(slot) ?? []), option])
    }
  }
  return found
}

function listError(listSchema: PhpRecord): PhpRecord {
  return given(listSchema, "errorMessage") !== null
    ? { list_error: { message: listSchema.errorMessage, signature: [listSchema.minItems, listSchema.maxItems, given(listSchema, "title") ?? ""] } }
    : {}
}

function linkedCount(listSchema: PhpRecord): PhpRecord {
  const target = given(listSchema, "sameCountAs")
  return target !== null ? { same_count_as: target } : {}
}

function extractEntries(kind: string, definition: PhpRecord, listKey: string, listSchema: PhpRecord): PhpRecord {
  const items = record(listSchema.items)
  const extras: PhpRecord = {
    rules: isPhpArray(definition.rules) ? definition.rules : [],
    ...(given(items, "errorMessage") !== null ? { entry_error: { message: items.errorMessage, signature: [items.maxLength] } } : {}),
    ...listError(listSchema),
    ...(given(definition, "catalog") !== null ? { catalog: definition.catalog } : {}),
  }
  return {
    kind,
    label: definition.label,
    list: listKey,
    item: given(listSchema, "title") ?? "",
    min: listSchema.minItems,
    max: listSchema.maxItems,
    initial: listSchema.initial,
    band: null,
    shape: ENTRIES,
    entry: { max_length: items.maxLength, multiline: given(items, "multiline") ?? false, help: given(items, "help") },
    same_count_as: given(listSchema, "sameCountAs"),
    columns: [],
    extras,
  }
}

function extract(kind: string, definition: PhpRecord): PhpRecord {
  const value = record(definition.value)
  const listKey = Object.keys(value)[0] ?? ""
  const listSchema = record(value[listKey])
  if (given(listSchema.items, "type") === "string") return extractEntries(kind, definition, listKey, listSchema)
  const layout = given(definition, "layout") ?? []
  const columnWidths = widths(layout, listKey)
  const optionCells = optionSlots(layout, listKey)
  const headings = list(given(headerRows(layout)[0], "content") ?? []).map(cellText)
  const rules = isPhpArray(definition.rules) ? definition.rules : []
  const required = new Set<string>()
  for (const rule of list(rules)) {
    const column = requiredColumn(rule, listKey)
    if (column !== null) required.add(column)
  }
  const columns: PhpRecord[] = []
  const columnErrors: PhpRecord = {}
  for (const [position, [key, raw]] of Object.entries(record(given(listSchema.items, "properties"))).entries()) {
    const schema = record(raw)
    let column = columnOf(key, schema)
    if (column.type === "choice" && optionCells.has(key)) {
      const heading = headings[position] ?? ""
      column = { ...column, option_columns: true, ...(heading !== "" && heading !== column.title ? { heading } : {}) }
    }
    column = { ...column, width: columnWidths.get(key) ?? null, required: required.has(key) }
    if (given(schema, "errorMessage") !== null) columnErrors[key] = { message: schema.errorMessage, signature: signature(column) }
    columns.push(column)
  }
  const extras: PhpRecord = {
    rules,
    ...(Object.keys(columnErrors).length === 0 ? {} : { column_errors: columnErrors }),
    ...listError(listSchema),
    ...(given(definition, "catalog") !== null ? { catalog: definition.catalog } : {}),
  }
  return {
    kind,
    label: definition.label,
    list: listKey,
    item: given(listSchema, "title") ?? "",
    min: listSchema.minItems,
    max: listSchema.maxItems,
    initial: listSchema.initial,
    band: band(given(definition, "layout") ?? []),
    ...header(given(definition, "layout") ?? []),
    ...linkedCount(listSchema),
    columns,
    extras,
  }
}

function comparable(definition: PhpRecord): PhpRecord {
  return {
    label: given(definition, "label"),
    props: given(definition, "props") ?? [],
    value: given(definition, "value") ?? [],
    rules: given(definition, "rules") ?? [],
    layout: given(definition, "layout") ?? [],
    ...(given(definition, "catalog") !== null ? { catalog: definition.catalog } : {}),
  }
}

export function readTable(kind: string, definition: PhpRecord, variables: string[]): TableDesign {
  const reason = unsupported(definition)
  if (reason !== null) return { design: null, reason: `${reason} ${JSON_POINTER}` }
  const design = fixedTable(definition) ? extractFixed(kind, definition) : extract(kind, definition)
  const rebuildsAs = (legacyHeaders: boolean): boolean => {
    try {
      return phpIdentical(defineBlock(kind, buildTable(design, legacyHeaders), variables), comparable(definition))
    } catch (error) {
      if (!(error instanceof TemplateValidationError)) throw error
      return false
    }
  }
  if (!rebuildsAs(false) && !rebuildsAs(true)) return { design: null, reason: `${UNSUPPORTED_PIECES}${JSON_POINTER}` }
  return { design, reason: null }
}

export function lockedTable(kind: string, stored: PhpRecord | null, variables: string[]): string | null {
  if (stored === null || readTable(kind, stored, variables).design !== null) return null
  return `La tabla «${phpString(given(stored, "label") ?? kind)}» no se puede cambiar desde el editor. ${JSON_POINTER}`
}

export function guardTable(kind: string, stored: PhpRecord | null, changed: PhpRecord, variables: string[]): void {
  if (stored !== null && phpIdentical(comparable(stored), comparable(changed))) return
  const locked = lockedTable(kind, stored, variables) ?? lockedTable(kind, changed, variables)
  if (locked !== null) definitionError(locked)
}

export function blockDesigns(definition: TemplateDefinition): Record<string, TableDesign> {
  const variables = Object.keys(definition.variables)
  return Object.fromEntries(Object.entries(definition.blocks).map(([kind, block]) => [kind, readTable(kind, record(block), variables)]))
}

export { schemaOptionTitle }
