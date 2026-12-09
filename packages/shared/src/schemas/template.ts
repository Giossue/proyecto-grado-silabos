import { z } from "zod"
import { collapsedSetting, responseHasOptions, responseSettingNames, scaleSettingProblem, type ResponseDisplay, type ResponseSettingName, type ResponseSettings } from "../lib/responseKinds"
import {
  addFailures,
  checkItems,
  childItems,
  field,
  fieldFailures,
  is,
  itemsAt,
  nestedItems,
  nullableField,
  prohibitedField,
  requiredField,
  sizeOf,
  sometimesField,
  valueAt,
  type Check,
  type ItemPath,
} from "./fields"
import { messages } from "./messages"
import { phpIsNumeric, phpLooseEquals } from "./php"

export const KEY_PATTERN = /^[a-z][a-z0-9_]*$/
export const RESPONSIBLES = ["carrera", "institucional"]
export const ORIENTATIONS = ["portrait", "landscape"]
export const KEY_MAX = 100
export const TITLE_MAX = 180

type Failures = (value: unknown, attribute: string) => string[] | Promise<string[]>

export const officialFormatSchema = z.object({ official: sometimesField("formato oficial", [is.boolean()]) })

export const aiReadPermissionSchema = z.object({ readable: requiredField("lectura de la IA", [is.boolean()]) })

export const aiReadPermissionBody = z.object({ readable: z.boolean().describe("La IA del docente puede leer el campo.") })

const SECTION_KEY_TAKEN = "La clave ya está siendo utilizada por otra sección."

export function sectionSchema(takenKeys: readonly string[] | null) {
  return z.object({
    title: requiredField("título", [is.string(), is.max(TITLE_MAX)]),
    orientation: sometimesField("orientación", [is.oneOf(ORIENTATIONS)]),
    position: sometimesField("posición", [is.integer(), is.min(1)]),
    ...(takenKeys === null
      ? {}
      : {
          key: requiredField("código de referencia", [
            is.string(),
            is.matches(KEY_PATTERN),
            is.max(KEY_MAX),
            is.refined((value) => (takenKeys.includes(value as string) ? [SECTION_KEY_TAKEN] : [])),
          ]),
        }),
  })
}

export function sectionOrderSchema(sectionIds: readonly string[]) {
  return z
    .object({ section_ids: requiredField("secciones", [is.array(), is.min(1)]) })
    .superRefine(async (input, context) => {
      await checkItems(context, itemsAt(input.section_ids, ["section_ids"]), "sección", [
        is.uuid(),
        is.distinct(),
        is.refined((value) => (typeof value !== "string" || !sectionIds.includes(value) ? ["La sección seleccionada no pertenece a la plantilla."] : [])),
      ], { required: true })
    })
}

export const fieldOrderSchema = z
  .object({ field_ids: requiredField("campos", [is.array(), is.min(1)]) })
  .superRefine(async (input, context) => {
    await checkItems(context, itemsAt(input.field_ids, ["field_ids"]), "campo", [is.uuid(), is.distinct()], { required: true })
  })

export function templateFieldSchema({ creating, keyAvailable }: { creating: boolean; keyAvailable?: (value: unknown) => Promise<boolean> }) {
  return z.object({
    label: nullableField("título", [is.string(), is.max(TITLE_MAX)]),
    quien_llena: field("quién lo llena", [is.oneOf(RESPONSIBLES)], creating ? { required: true } : { sometimes: true }),
    content: field("contenido", [is.array()], creating ? { required: true } : { sometimes: true }),
    type: prohibitedField("tipo retirado"),
    config: prohibitedField("configuración retirada"),
    ...(creating
      ? {
          position: sometimesField("posición", [is.integer(), is.min(1)]),
          key: requiredField("clave", [is.string(), is.matches(KEY_PATTERN), is.max(KEY_MAX), ...(keyAvailable ? [is.unique(keyAvailable)] : [])]),
        }
      : {}),
  })
}

const TABLE_KEY = /^[a-z][a-z0-9_]{0,40}\n?$/
export const COLUMN_TYPES = ["text", "choice", "number"]
export const TABLE_COLUMNS_MAX = 24
export const TABLE_OPTIONS_MAX = 30
export const TABLE_ROWS_MAX = 100

const TYPED_COLUMN_FIELDS: Record<string, string> = {
  max_length: "text",
  multiline: "text",
  options: "choice",
  maximum: "number",
  decimals: "number",
  catalog: "text",
  display: "choice",
  option_columns: "choice",
  heading: "choice",
}

function columnType(input: unknown, index: string): unknown {
  return valueAt(valueAt(valueAt(input, "columns"), index), "type")
}

export function excludedColumnPath(input: unknown, path: string): boolean {
  const match = /^columns\.([^.]+)\.([^.]+)/.exec(path)
  if (match === null || TYPED_COLUMN_FIELDS[match[2]] === undefined) return false
  return !phpLooseEquals(columnType(input, match[1]) ?? null, TYPED_COLUMN_FIELDS[match[2]])
}

function normalizedLabel(label: unknown): string {
  return typeof label === "string" ? label.replace(/\s+/gu, " ").replace(/^[ \t\n\r\0\v]+|[ \t\n\r\0\v]+$/g, "").toLowerCase() : ""
}

function repeatedOption(input: unknown): Failures {
  return (value, attribute) => {
    const match = /^columns\.(\d+)\.options\.(\d+)\.label$/.exec(attribute)
    if (match === null || typeof value !== "string") return []
    const options = valueAt(valueAt(valueAt(input, "columns"), match[1]), "options")
    const entries = typeof options === "object" && options !== null ? Object.entries(options) : options === undefined || options === null ? [] : [["0", options] as const]
    const repeated = entries.some(
      ([position, option]) => Number.parseInt(position, 10) < Number(match[2]) && typeof option === "object" && option !== null && normalizedLabel((option as Record<string, unknown>).label) === normalizedLabel(value),
    )
    return repeated ? ["La opción está repetida."] : []
  }
}

function comparedTo(operator: "gte" | "lte", input: unknown, key: string, message: string): Check {
  return {
    test: (value) => {
      const other = valueAt(input, key) ?? null
      if (phpIsNumeric(value) && phpIsNumeric(other)) {
        const left = Number(String(value).trim())
        const right = Number(String(other).trim())
        return (operator === "gte" ? left >= right : left <= right) ? null : message
      }
      const type = (item: unknown) => (item === undefined || item === null ? "null" : typeof item === "object" ? "array" : typeof item)
      if (type(value) !== type(other)) return message
      const left = sizeOf(value, "numeric")
      const right = sizeOf(other, "numeric")
      return (operator === "gte" ? left >= right : left <= right) ? null : message
    },
  }
}

function bounded(operator: "gt" | "lt", limit: number): Check {
  return {
    test: (value, { label }) => {
      const passes = phpIsNumeric(value) && (operator === "gt" ? sizeOf(value, "numeric") > limit : sizeOf(value, "numeric") < limit)
      return passes ? null : operator === "gt" ? messages.gt(label, limit) : messages.lt(label, limit)
    },
  }
}

const BETWEEN_LIMITS = "«Al empezar» debe estar entre el mínimo y el máximo."
const ADD_COLUMN = "Agregue al menos una columna."
const ADD_OPTION = "Agregue al menos una opción."
const ADD_TABLE = "Agregue al menos una tabla."
export const TABLE_SHAPES = ["rows", "entries", "fixed"]
const LIST_LINK = /^[a-z][a-z0-9_]{0,99}\/[a-z][a-z0-9_]{0,40}(\.[a-z][a-z0-9_]{0,40})*$/
export const SAME_COUNT_INVALID = "Elija una lista anterior para «Misma cantidad que otra lista»."
export const TABLE_CATALOG_FIELDS = ["author", "title", "year", "place", "publisher", "isbn", "call_number", "format"]
export const CATALOG_COLUMNS_MISSING = "Elija qué dato del libro va en al menos una columna."
export const CATALOG_FIELD_REPEATED = "Ese dato del libro ya va en otra columna."
const CATALOG_FIELD_INVALID = "Elija un dato del libro de la lista."
const HEADER_SIZE_INVALID = "El tamaño de letra del encabezado va de 6 a 72 puntos, en pasos de 0,5."
const OPTION_SIZE_INVALID = "El tamaño de letra de las opciones va de 6 a 72 puntos, en pasos de 0,5."
export const CHOICE_MARKS = ["marca", "círculo"]
const CHOICE_MARK_INVALID = "Elija cómo marca el docente: con una X o con un círculo."
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/

const CELL_ALIGNMENTS = ["left", "center", "right", "justify"]
const CELL_SIZE_INVALID = "El tamaño de letra de la celda va de 6 a 72 puntos, en pasos de 0,5."
const SHOW_IF_INVALID = "Elija el dato del sistema y cuándo se muestra la tabla."
const SHOW_IF_TESTS = ["zero", "empty"]

function showIfFailures(value: unknown): string[] {
  if (value === null || value === undefined) return []
  if (typeof value !== "object" || Array.isArray(value)) return [SHOW_IF_INVALID]
  const condition = value as Record<string, unknown>
  const keys = Object.keys(condition)
  const tests = keys.filter((key) => SHOW_IF_TESTS.includes(key))
  const valid = keys.length === 2 && tests.length === 1 && typeof condition.variable === "string" && TABLE_KEY.test(condition.variable) && typeof condition[tests[0]!] === "boolean"
  return valid ? [] : [SHOW_IF_INVALID]
}

const QUESTION_TYPES = ["choice", "text", "number"]
const QUESTIONS_MAX = 20
const PARTS_MAX = 20
const SHOW_IF_QUESTION_INVALID = "Elija una pregunta con opciones de esta tabla y la respuesta con la que se muestra."
const CELL_QUESTION_INVALID = "Elija una pregunta de esta tabla."
const CELL_OPTION_INVALID = "Elija una opción de esa pregunta."
const PART_INVALID = "Cada parte de la celda lleva un texto, un dato del sistema o una respuesta."
type AskedQuestion = { type: unknown; options: string[] }

function askedQuestions(questions: unknown): Map<string, AskedQuestion> {
  const found = new Map<string, AskedQuestion>()
  for (const [, question] of itemsAt(questions, [])) {
    const key = valueAt(question, "key")
    if (typeof key !== "string" || key === "") continue
    const options = itemsAt(valueAt(question, "options"), []).map(([, option]) => valueAt(option, "value")).filter((value): value is string => typeof value === "string")
    found.set(key, { type: valueAt(question, "type"), options })
  }
  return found
}

function showIfQuestion(questions: unknown, asked: Map<string, AskedQuestion>): Failures {
  return (value, attribute) => {
    const own = valueAt(valueAt(questions, attribute.split(".")[1] ?? ""), "key")
    const question = valueAt(value, "question")
    const target = typeof question === "string" && question !== own ? asked.get(question) : undefined
    const equals = valueAt(value, "equals")
    const keys = typeof value === "object" && value !== null ? Object.keys(value) : []
    return keys.length === 2 && target?.type === "choice" && typeof equals === "string" && target.options.includes(equals) ? [] : [SHOW_IF_QUESTION_INVALID]
  }
}

async function checkQuestions(context: z.RefinementCtx, questions: unknown): Promise<void> {
  const items = itemsAt(questions, ["questions"])
  const asked = askedQuestions(questions)
  const typed = (type: string) => items.filter(([, question]) => valueAt(question, "type") === type)
  const check = async (from: [ItemPath, unknown][], key: string, label: string, checks: Check[], options: Parameters<typeof checkItems>[4] = {}) => checkItems(context, nestedItems(from, key), label, checks, options)
  await check(items, "key", "nombre interno de la pregunta", [is.string(), is.matches(TABLE_KEY), is.distinct()], { nullable: true })
  await check(items, "title", "pregunta", [is.string(), is.max(300)], { required: true, requiredMessage: "Escriba la pregunta." })
  await check(items, "type", "tipo de respuesta", [is.oneOf(QUESTION_TYPES, "Elija el tipo de respuesta de la lista.")], { required: true })
  await check(typed("text"), "max_length", "máximo de caracteres", [is.integer(), is.min(1), is.max(20000)], { required: true })
  await check(typed("text"), "multiline", "varias líneas", [is.boolean()], { sometimes: true })
  await check(typed("choice"), "options", "opciones", [is.array(), is.min(1, ADD_OPTION), is.max(TABLE_OPTIONS_MAX)], { required: true, requiredMessage: ADD_OPTION })
  const options = childItems(typed("choice"), "options")
  await checkItems(context, nestedItems(options, "label"), "texto de la opción", [is.string(), is.max(300)], { required: true, requiredMessage: "Escriba el texto de la opción." })
  await checkItems(context, nestedItems(options, "value"), "clave de la opción", [is.string(), is.matches(TABLE_KEY)], { nullable: true })
  await check(typed("number"), "maximum", "número máximo", [is.numeric(), bounded("gt", 0), bounded("lt", 1000000000)], { required: true })
  await check(typed("number"), "decimals", "decimales", [is.integer(), is.min(0), is.max(6)], { required: true })
  await check(items, "show_if", "mostrar solo si", [is.refined(showIfQuestion(questions, asked))], { nullable: true })
}

function cellQuestion(asked: Map<string, AskedQuestion>): Failures {
  return (value) => (typeof value === "string" && asked.has(value) ? [] : [CELL_QUESTION_INVALID])
}

function partFailures(asked: Map<string, AskedQuestion>): Failures {
  return (value) => {
    const part = typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null
    const keys = part === null ? [] : Object.keys(part)
    const sources = keys.filter((key) => ["text", "variable", "question"].includes(key))
    if (part === null || sources.length !== 1 || keys.some((key) => !["text", "variable", "question", "option"].includes(key))) return [PART_INVALID]
    const source = sources[0]!
    if (source === "text") return (part.text === null || (typeof part.text === "string" && [...part.text].length <= 1000)) && part.option === undefined ? [] : [PART_INVALID]
    if (source === "variable") return typeof part.variable === "string" && TABLE_KEY.test(part.variable) && part.option === undefined ? [] : [PART_INVALID]
    const question = typeof part.question === "string" ? asked.get(part.question) : undefined
    if (question === undefined) return [CELL_QUESTION_INVALID]
    return part.option === undefined || (typeof part.option === "string" && question.options.includes(part.option)) ? [] : [CELL_OPTION_INVALID]
  }
}

async function checkFixedTables(context: z.RefinementCtx, tables: unknown, asked: Map<string, AskedQuestion> = new Map()): Promise<void> {
  const items = itemsAt(tables, ["tables"])
  await checkItems(context, nestedItems(items, "when"), "mostrar solo si", [is.refined(showIfFailures)], { nullable: true })
  await checkItems(context, nestedItems(items, "rows"), "filas", [is.array(), is.min(1, "Agregue al menos una fila a la tabla."), is.max(TABLE_ROWS_MAX)], { required: true, requiredMessage: "Agregue al menos una fila a la tabla." })
  const rows = childItems(items, "rows")
  await checkItems(context, nestedItems(rows, "cells"), "celdas", [is.array(), is.min(1, "Agregue al menos una celda a la fila."), is.max(TABLE_COLUMNS_MAX)], { required: true, requiredMessage: "Agregue al menos una celda a la fila." })
  const cells = childItems(rows, "cells")
  const check = async (key: string, label: string, checks: Check[]) => checkItems(context, nestedItems(cells, key), label, checks, { nullable: true })
  await check("text", "texto de la celda", [is.string(), is.max(1000)])
  await check("variable", "dato del sistema", [is.string(), is.matches(TABLE_KEY)])
  await check("header", "encabezado", [is.boolean()])
  await check("colspan", "columnas combinadas", [is.integer(), is.min(1), is.max(TABLE_COLUMNS_MAX)])
  await check("rowspan", "filas combinadas", [is.integer(), is.min(1), is.max(TABLE_ROWS_MAX)])
  await check("width", "ancho", [is.array()])
  await checkItems(context, childItems(cells, "width"), "ancho de la columna", [is.integer(), is.min(0), is.max(1200)], { required: true })
  await check("background", "fondo de la celda", [is.string(), is.matches(HEX_COLOR, "Elija un color válido para el fondo de la celda.")])
  await check("color", "color de letra de la celda", [is.string(), is.matches(HEX_COLOR, "Elija un color válido para la letra de la celda.")])
  await check("align", "alineación de la celda", [is.oneOf(CELL_ALIGNMENTS, "Elija la alineación de la celda de la lista.")])
  await check("bold", "negrita de la celda", [is.boolean()])
  await check("size", "tamaño de letra de la celda", [is.refined(pointSize(CELL_SIZE_INVALID))])
  await check("question", "pregunta de la celda", [is.refined(cellQuestion(asked))])
  for (const [path, cell] of cells) {
    const option = valueAt(cell, "option")
    if (option === undefined || option === null) continue
    const question = asked.get(String(valueAt(cell, "question") ?? ""))
    if (typeof option !== "string" || question === undefined || !question.options.includes(option)) context.addIssue({ code: "custom", message: CELL_OPTION_INVALID, path: [...path, "option"] })
  }
  await check("parts", "partes de la celda", [is.array(), is.min(1, "Agregue al menos una parte a la celda."), is.max(PARTS_MAX)])
  await checkItems(context, childItems(cells, "parts"), "parte de la celda", [is.refined(partFailures(asked))])
}


function pointSize(message: string): (value: unknown) => string[] {
  return (value) => {
    const size = typeof value === "number" ? value : Number.NaN
    return size >= 6 && size <= 72 && Number.isInteger(size * 2) ? [] : [message]
  }
}

export function tableDesignSchema(input: unknown) {
  const tableKey = is.matches(TABLE_KEY)
  const entries = valueAt(input, "shape") === "entries"
  const fixed = valueAt(input, "shape") === "fixed"
  const counted = fixed ? sometimesField : requiredField
  const columns = [is.array(), is.min(1, ADD_COLUMN), is.max(TABLE_COLUMNS_MAX, "La tabla admite hasta 24 columnas.")]
  const rows = entries ? "entradas" : "filas"
  return z
    .object({
      kind: requiredField("nombre interno de la tabla", [is.string(), tableKey]),
      new: sometimesField("tabla nueva", [is.boolean()]),
      label: requiredField("título de la tabla", [is.string(), is.max(120)]),
      list: nullableField("nombre interno de las filas", [is.string(), tableKey]),
      item: counted(entries ? "nombre de cada entrada" : "nombre de cada fila", [is.string(), is.max(60)]),
      min: counted(`mínimo de ${rows}`, [is.integer(), is.min(0), is.max(TABLE_ROWS_MAX)]),
      max: counted(`máximo de ${rows}`, [is.integer(), is.min(1), is.max(TABLE_ROWS_MAX), comparedTo("gte", input, "min", `El máximo de ${rows} no puede ser menor que el mínimo.`)]),
      initial: counted(`${rows} al empezar`, [is.integer(), comparedTo("gte", input, "min", BETWEEN_LIMITS), comparedTo("lte", input, "max", BETWEEN_LIMITS)]),
      band: nullableField("color de filas alternas", [is.string(), is.matches(/^#[0-9a-fA-F]{6}\n?$/)]),
      shape: sometimesField("forma de la tabla", [is.oneOf(TABLE_SHAPES)]),
      group: nullableField("nombre interno de las preguntas", [is.string(), tableKey]),
      questions: sometimesField("preguntas", [is.array(), is.max(QUESTIONS_MAX, "La tabla admite hasta 20 preguntas.")]),
      tables: fixed ? requiredField("tablas", [is.array(), is.min(1, ADD_TABLE), is.max(10)], { requiredMessage: ADD_TABLE }) : sometimesField("tablas", [is.array()]),
      columns: entries || fixed ? sometimesField("columnas", [is.array(), is.max(TABLE_COLUMNS_MAX, "La tabla admite hasta 24 columnas.")]) : requiredField("columnas", columns, { requiredMessage: ADD_COLUMN }),
      entry: entries ? requiredField("cada entrada", [is.array()]) : sometimesField("cada entrada", [is.array()]),
      header: nullableField("estilo del encabezado", [is.array()]),
      same_count_as: nullableField("misma cantidad que otra lista", [is.refined((value) => (typeof value === "string" && LIST_LINK.test(value) ? [] : [SAME_COUNT_INVALID]))]),
      extras: sometimesField("datos guardados de la tabla", [is.array()]),
    })
    .superRefine(async (values, context) => {
      if (fixed) {
        await checkQuestions(context, values.questions)
        await checkFixedTables(context, values.tables, askedQuestions(values.questions))
        return
      }
      if (entries) {
        const entry = [[["entry"], values.entry]] as [ItemPath, unknown][]
        await checkItems(context, nestedItems(entry, "max_length"), "máximo de caracteres", [is.integer(), is.min(1), is.max(20000)], { required: true })
        await checkItems(context, nestedItems(entry, "multiline"), "varias líneas", [is.boolean()], { sometimes: true })
        await checkItems(context, nestedItems(entry, "help"), "ayuda de ejemplo", [is.string(), is.max(200)], { nullable: true })
      }
      if (!entries && values.header !== null && typeof values.header === "object") {
        const header = [[["header"], values.header]] as [ItemPath, unknown][]
        await checkItems(context, nestedItems(header, "background"), "fondo del encabezado", [is.string(), is.matches(HEX_COLOR, "Elija un color válido para el fondo del encabezado.")], { nullable: true })
        await checkItems(context, nestedItems(header, "color"), "color de letra del encabezado", [is.string(), is.matches(HEX_COLOR, "Elija un color válido para la letra del encabezado.")], { nullable: true })
        await checkItems(context, nestedItems(header, "size"), "tamaño de letra del encabezado", [is.refined(pointSize(HEADER_SIZE_INVALID))], { nullable: true })
        await checkItems(context, nestedItems(header, "sub_size"), "tamaño de letra de las opciones", [is.refined(pointSize(OPTION_SIZE_INVALID))], { nullable: true })
        await checkItems(context, nestedItems(header, "bold"), "negrita del encabezado", [is.boolean()], { nullable: true })
      }
      const columns = itemsAt(values.columns, ["columns"])
      const kept = (items: [ItemPath, unknown][]) => items.filter(([path]) => !excludedColumnPath(input, path.map(String).join(".")))
      const check = async (key: string, label: string, checks: Check[], options: Parameters<typeof checkItems>[4] = {}) =>
        checkItems(context, kept(nestedItems(columns, key)), label, checks, options)
      await check("key", "nombre interno de la columna", [is.string(), tableKey, is.distinct()], { nullable: true })
      await check("title", "nombre de la columna", [is.string(), is.max(300)], { required: true, requiredMessage: "Escriba el nombre de la columna." })
      await check("type", "tipo de celda", [is.oneOf(COLUMN_TYPES)], { required: true })
      await check("max_length", "máximo de caracteres", [is.integer(), is.min(1), is.max(20000)], { required: true })
      await check("multiline", "varias líneas", [is.boolean()], { sometimes: true })
      await check("options", "opciones", [is.array(), is.min(1, ADD_OPTION), is.max(TABLE_OPTIONS_MAX)], { required: true, requiredMessage: ADD_OPTION })
      const options = kept(childItems(columns, "options"))
      await checkItems(context, kept(nestedItems(options, "label")), "texto de la opción", [is.string(), is.max(300), is.refined(repeatedOption(input))], {
        required: true,
        requiredMessage: "Escriba el texto de la opción.",
      })
      await checkItems(context, kept(nestedItems(options, "value")), "clave de la opción", [is.string(), tableKey], { nullable: true })
      await check("maximum", "número máximo", [is.numeric(), bounded("gt", 0), bounded("lt", 1000000000)], { required: true })
      await check("decimals", "decimales", [is.integer(), is.min(0), is.max(6)], { required: true })
      await check("width", "ancho", [is.integer(), is.min(20), is.max(1200)], { nullable: true })
      await check("required", "obligatoria", [is.boolean()], { sometimes: true })
      await check("display", "cómo marca el docente", [is.oneOf(CHOICE_MARKS, CHOICE_MARK_INVALID)], { nullable: true })
      await check("option_columns", "opciones como columnas", [is.boolean()], { sometimes: true })
      await check("heading", "encabezado agrupado", [is.string(), is.max(300)], { nullable: true })
      await check("catalog", "dato del libro", [is.oneOf(TABLE_CATALOG_FIELDS, CATALOG_FIELD_INVALID), is.distinct(CATALOG_FIELD_REPEATED)], { nullable: true })
    })
}

export const FIELD_HELP_MAX = 200
export const FIELD_LIMIT_MIN = 1
export const FIELD_LIMIT_MAX = 50000
export const FIELD_LIMIT_INVALID = "El límite de caracteres debe ser un número entero entre 1 y 50 000."

export const DRAFT_ROOT_KEYS = ["document", "variables", "blocks", "required_sections", "library_sections", "presets", "response_policy"]

const ROOT_LABELS: Record<string, string> = {
  document: "documento",
  variables: "datos del sistema",
  blocks: "bloques",
  response_policy: "política de respuestas",
  required_sections: "secciones obligatorias",
  library_sections: "secciones de biblioteca",
  presets: "plantillas listas",
}

type DraftOptions = {
  formatVersion: number
  choices: (key: string) => string[]
  repeatedFieldKey: (value: unknown) => string[]
  contentFailures: Failures
}

export function templateDraftSchema(options: DraftOptions) {
  const roots = Object.fromEntries(
    DRAFT_ROOT_KEYS.map((key) => [key, key === "response_policy" ? sometimesField(ROOT_LABELS[key], [is.oneOf(["protected"])]) : sometimesField(ROOT_LABELS[key], [is.array()])]),
  )
  const layout: [string, string, Check, string][] = [
    ["margin_cm", "margen", is.numeric(), "margin_cm"],
    ["title_font_size", "tamaño del título", is.integer(), "title"],
    ["section_font_size", "tamaño de las secciones", is.integer(), "section"],
    ["body_font_size", "tamaño del contenido", is.integer(), "body"],
  ]
  return z
    .object({
      version: requiredField("versión", [is.integer(), is.oneOf(["1", String(options.formatVersion)])]),
      title: sometimesField("título del documento", [is.string(), is.max(TITLE_MAX)], { nullable: true }),
      layout: sometimesField("diseño", [is.array()]),
      lists: sometimesField("listas", [is.array(), is.max(20)]),
      block_changes: sometimesField("tablas cambiadas", [is.array(), is.max(20)]),
      ...roots,
      sections: field("secciones", [is.array(), is.max(60)], { present: true }),
    })
    .meta({ errorOrder: ["version", "title", "layout", ...layout.map(([key]) => `layout.${key}`), "lists", "block_changes", ...DRAFT_ROOT_KEYS, "sections"] })
    .superRefine(async (input, context) => {
      for (const [key, label, type, choice] of layout) {
        addFailures(context, ["layout", key], await fieldFailures(valueAt(input.layout, key), label, [type, is.oneOf(options.choices(choice))], { sometimes: true }))
      }
      const lists = itemsAt(input.lists, ["lists"])
      await checkItems(context, nestedItems(lists, "block"), "bloque de la lista", [is.string(), is.max(40)], { required: true })
      await checkItems(context, nestedItems(lists, "path"), "lista", [is.string(), is.max(200)], { required: true })
      await checkItems(context, nestedItems(lists, "min"), "mínimo", [is.integer(), is.min(0), is.max(100)], { required: true })
      await checkItems(context, nestedItems(lists, "max"), "máximo", [is.integer(), is.min(1), is.max(100)], { required: true })
      await checkItems(context, nestedItems(lists, "initial"), "al empezar", [is.integer(), is.min(0), is.max(100)], { required: true })
      const sections = itemsAt(input.sections, ["sections"])
      await checkItems(context, nestedItems(sections, "key"), "clave de la sección", [is.string(), is.matches(KEY_PATTERN), is.max(KEY_MAX), is.distinct()], { required: true })
      await checkItems(context, nestedItems(sections, "title"), "título de la sección", [is.string(), is.max(TITLE_MAX)], { required: true })
      await checkItems(context, nestedItems(sections, "orientation"), "orientación", [is.oneOf(ORIENTATIONS)], { sometimes: true })
      await checkItems(context, nestedItems(sections, "fields"), "campos", [is.array(), is.max(60)], { sometimes: true })
      const fields = childItems(sections, "fields")
      await checkItems(context, nestedItems(fields, "key"), "clave del campo", [is.string(), is.matches(KEY_PATTERN), is.max(KEY_MAX), is.refined(options.repeatedFieldKey)], { required: true })
      await checkItems(context, nestedItems(fields, "label"), "nombre del campo", [is.string(), is.max(TITLE_MAX)], { nullable: true })
      await checkItems(context, nestedItems(fields, "quien_llena"), "quién lo llena", [is.oneOf(RESPONSIBLES)], { required: true })
      await checkItems(context, nestedItems(fields, "show_if"), "mostrar solo si", [is.array()], { sometimes: true, nullable: true })
      await checkItems(context, nestedItems(fields, "help"), "ayuda", [is.string(), is.max(FIELD_HELP_MAX)], { sometimes: true, nullable: true })
      await checkItems(context, nestedItems(fields, "content"), "contenido", [is.refined(options.contentFailures)], { required: true })
    })
}

export const CONDITION_OPTIONS_REQUIRED = "Elija al menos una opción"

export const conditionChoiceSchema = z
  .object({ source: z.string(), options: z.array(z.string()) })
  .superRefine((choice, context) => {
    if (choice.source && choice.options.length === 0) context.addIssue({ code: "custom", path: ["options"], message: CONDITION_OPTIONS_REQUIRED })
  })

export const RESPONSE_OPTIONS_REQUIRED = "Escriba al menos una opción."
const RESPONSE_CONDITION_REQUIRED = "Elija al menos una opción para «Mostrar solo si»"

const responseOptionSchema = z.object({ const: z.string(), title: z.string() })
const wholeOrNull = (text: string): number | null => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : null)
const inRange = (text: string, max: number): boolean => text.trim() === "" || ((wholeOrNull(text) ?? 0) >= 1 && (wholeOrNull(text) ?? 0) <= max)
const optionCount = (count: number): string => (count === 1 ? "1 opción" : `${count} opciones`)

type ResponseToolContext = { fixed: boolean; conditional: boolean; current: Pick<ResponseSettings, "minChoices" | "maxChoices"> | null }
type ResponseToolValues = { kind: string; options: unknown[]; minChoices: string; maxChoices: string; scaleMin?: string; scaleMax?: string; minLabel?: string; maxLabel?: string }

const scaleSettings = (values: ResponseToolValues): Partial<Record<ResponseSettingName, unknown>> => ({
  scaleMin: values.scaleMin === undefined ? undefined : wholeOrNull(values.scaleMin) ?? values.scaleMin,
  scaleMax: values.scaleMax === undefined ? undefined : wholeOrNull(values.scaleMax) ?? values.scaleMax,
  minLabel: values.minLabel === undefined ? undefined : collapsedSetting(values.minLabel),
  maxLabel: values.maxLabel === undefined ? undefined : collapsedSetting(values.maxLabel),
})

function scaleError(values: ResponseToolValues): string {
  if (!responseSettingNames(values.kind).includes("scaleMin")) return ""
  const settings = scaleSettings(values)
  for (const name of ["scaleMin", "scaleMax", "minLabel", "maxLabel"] as const) {
    const problem = settings[name] === undefined ? null : scaleSettingProblem(name, settings[name])
    if (problem) return problem
  }
  return ""
}

function responseSettingsError(values: ResponseToolValues, { fixed, current }: ResponseToolContext): string {
  const { kind, options, minChoices, maxChoices } = values
  const count = options.length
  if (fixed) {
    const min = current?.minChoices
    const max = current?.maxChoices
    if (min && min > count) return `Esta respuesta pide elegir al menos ${min}: deje al menos ${optionCount(min)}.`
    if (max && max > count) return `Esta respuesta permite elegir hasta ${max}: deje al menos ${optionCount(max)}.`
    return ""
  }
  const names = responseSettingNames(kind)
  if (names.includes("minChoices") && (minChoices.trim() || maxChoices.trim())) {
    if (count === 0) return "Escriba las opciones antes de fijar cuántas elegir."
    if (!inRange(minChoices, count) || !inRange(maxChoices, count)) return `Cuántas elegir va de 1 a ${count}, el número de opciones.`
    const min = wholeOrNull(minChoices)
    const max = wholeOrNull(maxChoices)
    if (min !== null && max !== null && min > max) return "El mínimo para elegir no puede superar el máximo."
  }
  return scaleError(values)
}

export function responseToolSchema(context: ResponseToolContext) {
  return z
    .object({
      kind: z.string(),
      options: z.array(responseOptionSchema),
      required: z.boolean(),
      help: z.string(),
      minChoices: z.string(),
      maxChoices: z.string(),
      display: z.enum(["lista", "desplegable"]),
      scaleMin: z.string().optional(),
      scaleMax: z.string().optional(),
      minLabel: z.string().optional(),
      maxLabel: z.string().optional(),
      singleLine: z.boolean().optional(),
      numberFormat: z.enum(["numero", "horas"]).optional(),
      condition: z.object({ source: z.string(), options: z.array(z.string()) }),
    })
    .superRefine((values, issues) => {
      if (context.fixed && responseHasOptions(values.kind) && values.options.length === 0) issues.addIssue({ code: "custom", path: ["options"], message: RESPONSE_OPTIONS_REQUIRED })
      const settings = responseSettingsError(values, context)
      if (settings) issues.addIssue({ code: "custom", path: ["settings"], message: settings })
      if (context.conditional && values.condition.source && values.condition.options.length === 0) issues.addIssue({ code: "custom", path: ["condition"], message: RESPONSE_CONDITION_REQUIRED })
    })
    .transform((values) => ({
      ...values,
      settings: {
        required: values.required,
        help: values.help,
        minChoices: wholeOrNull(values.minChoices) ?? undefined,
        maxChoices: wholeOrNull(values.maxChoices) ?? undefined,
        display: values.display as ResponseDisplay,
        ...(scaleSettings(values) as Pick<ResponseSettings, "scaleMin" | "scaleMax" | "minLabel" | "maxLabel">),
        ...(values.singleLine === undefined ? {} : { singleLine: values.singleLine }),
        ...(values.numberFormat === undefined ? {} : { numberFormat: values.numberFormat }),
      } satisfies ResponseSettings,
    }))
}

export type ResponseToolValuesInput = z.input<ReturnType<typeof responseToolSchema>>

const designerColumnSchema = z.object({
  key: z.string().optional(),
  title: z.string(),
  type: z.enum(["text", "choice", "number"]),
  max_length: z.string(),
  multiline: z.boolean().optional(),
  options: z.array(z.object({ value: z.string().optional(), label: z.string() })).optional(),
  maximum: z.string(),
  decimals: z.string(),
  width: z.string(),
  required: z.boolean(),
  catalog: z.string().optional(),
  option_columns: z.boolean().optional(),
  heading: z.string().optional(),
  display: z.enum(["marca", "círculo"]).optional(),
})

const wholeOrText = (value: string): number | string => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : value.trim())
const decimalOrText = (value: string): number | string => (/^\d+([.,]\d+)?$/.test(value.trim()) ? Number(value.trim().replace(",", ".")) : value.trim())

function designerColumn(column: z.output<typeof designerColumnSchema>, catalog: boolean) {
  const base = { ...(column.key ? { key: column.key } : {}), title: column.title.trim(), type: column.type, width: column.width.trim() === "" ? null : wholeOrText(column.width), required: column.required }
  if (column.type === "choice") return { ...base, options: (column.options ?? []).map((option) => ({ ...(option.value ? { value: option.value } : {}), label: option.label })), ...optionColumns(column) }
  if (column.type === "number") return { ...base, maximum: decimalOrText(column.maximum), decimals: wholeOrText(column.decimals) }
  return { ...base, max_length: wholeOrText(column.max_length), multiline: column.multiline ?? false, ...(catalog && column.catalog ? { catalog: column.catalog } : {}) }
}

function optionColumns(column: z.output<typeof designerColumnSchema>) {
  if (!column.option_columns) return {}
  const heading = column.heading?.trim() ?? ""
  return { option_columns: true as const, ...(heading ? { heading } : {}), ...(column.display === "círculo" ? { display: "círculo" as const } : {}) }
}

const fixedPartSchema = z.object({ text: z.string().optional(), variable: z.string().optional(), question: z.string().optional(), option: z.string().optional() })
const fixedCellSchema = z.object({
  text: z.string().optional(),
  variable: z.string().optional(),
  question: z.string().optional(),
  option: z.string().optional(),
  parts: z.array(fixedPartSchema).optional(),
  header: z.boolean().optional(),
  colspan: z.number().optional(),
  rowspan: z.number().optional(),
  width: z.array(z.number()).optional(),
  background: z.string().optional(),
  color: z.string().optional(),
  align: z.enum(["left", "center", "right", "justify"]).optional(),
  bold: z.boolean().optional(),
  size: z.number().optional(),
})
const fixedTableSchema = z.object({
  when: z.object({ variable: z.string(), zero: z.boolean().optional(), empty: z.boolean().optional() }).nullable(),
  rows: z.array(z.object({ cells: z.array(fixedCellSchema) })),
})

const fixedQuestionSchema = z.object({
  key: z.string(),
  title: z.string(),
  type: z.enum(["choice", "text", "number"]),
  options: z.array(z.object({ value: z.string().optional(), label: z.string() })).optional(),
  max_length: z.number().optional(),
  multiline: z.boolean().optional(),
  maximum: z.number().optional(),
  decimals: z.number().optional(),
  display: z.enum(["marca", "círculo"]).optional(),
  show_if: z.object({ question: z.string(), equals: z.string() }).nullable().optional(),
})

export type FixedPart = z.infer<typeof fixedPartSchema>
export type FixedCell = z.infer<typeof fixedCellSchema>
export type FixedTable = z.infer<typeof fixedTableSchema>
export type FixedQuestion = z.infer<typeof fixedQuestionSchema>

const designerHeaderSchema = z.object({ background: z.string().nullable(), color: z.string().nullable(), size: z.string(), bold: z.boolean().nullable(), sub_size: z.string().optional() })
const pointsOrNull = (value: string | undefined): number | string | null => (value === undefined || value.trim() === "" ? null : decimalOrText(value))

function designerHeader(header: z.output<typeof designerHeaderSchema>, grouped: boolean) {
  const sub = grouped ? pointsOrNull(header.sub_size) : null
  return { background: header.background, color: header.color, size: pointsOrNull(header.size), bold: header.bold, ...(sub === null ? {} : { sub_size: sub }) }
}

export const tableDesignerSchema = z
  .object({
    kind: z.string(),
    label: z.string(),
    list: z.string(),
    item: z.string(),
    min: z.string(),
    max: z.string(),
    initial: z.string(),
    band: z.string().nullable(),
    columns: z.array(designerColumnSchema),
    shape: z.enum(["rows", "entries", "fixed"]).optional(),
    tables: z.array(fixedTableSchema).optional(),
    group: z.string().optional(),
    questions: z.array(fixedQuestionSchema).optional(),
    entry: z.object({ max_length: z.string(), multiline: z.boolean(), help: z.string() }).optional(),
    same_count_as: z.string().nullable().optional(),
    header: designerHeaderSchema.nullable().optional(),
    catalog: z.boolean().optional(),
    extras: z.record(z.string(), z.unknown()).optional(),
  })
  .superRefine((draft, issues) => {
    if (draft.shape === "entries" && draft.same_count_as === "") issues.addIssue({ code: "custom", path: ["same_count_as"], message: SAME_COUNT_INVALID })
    if (draft.shape === "entries" || draft.shape === "fixed" || !draft.catalog) return
    const mapped = draft.columns.map((column) => (column.type === "text" ? column.catalog ?? "" : ""))
    if (mapped.every((field) => field === "")) issues.addIssue({ code: "custom", path: ["catalog"], message: CATALOG_COLUMNS_MISSING })
    mapped.forEach((field, index) => {
      if (field !== "" && mapped.indexOf(field) < index) issues.addIssue({ code: "custom", path: ["columns", index, "catalog"], message: CATALOG_FIELD_REPEATED })
    })
  })
  .transform((draft): TableDesignerOutput => (draft.shape === "fixed" ? fixedDesign(draft) : {
    kind: draft.kind,
    label: draft.label.trim(),
    list: draft.list,
    item: draft.item.trim(),
    min: wholeOrText(draft.min),
    max: wholeOrText(draft.max),
    initial: wholeOrText(draft.initial),
    band: draft.band,
    ...(draft.shape !== "entries" && draft.header
      ? { header: designerHeader(draft.header, draft.columns.some((column) => column.type === "choice" && column.option_columns)) }
      : {}),
    ...(draft.shape === "entries"
      ? {
          shape: "entries" as const,
          entry: { max_length: wholeOrText(draft.entry?.max_length ?? ""), multiline: draft.entry?.multiline ?? false, help: draft.entry?.help.trim() || null },
          same_count_as: draft.same_count_as ?? null,
        }
      : {}),
    columns: draft.shape === "entries" ? [] : draft.columns.map((column) => designerColumn(column, draft.catalog ?? false)),
    ...(draft.extras ? { extras: draft.extras } : {}),
  }))

type DesignerColumnOutput = ReturnType<typeof designerColumn>

export type TableDesignerOutput = {
  kind: string
  label: string
  list?: string
  item?: string
  min?: number | string
  max?: number | string
  initial?: number | string
  band?: string | null
  header?: ReturnType<typeof designerHeader>
  shape?: "entries" | "fixed"
  entry?: { max_length: number | string; multiline: boolean; help: string | null }
  same_count_as?: string | null
  tables?: FixedTable[]
  group?: string
  questions?: FixedQuestion[]
  columns: DesignerColumnOutput[]
  extras?: Record<string, unknown>
}

function fixedDesign(draft: { kind: string; label: string; tables?: FixedTable[]; group?: string; questions?: FixedQuestion[]; extras?: Record<string, unknown> }): TableDesignerOutput {
  const asked = draft.questions?.length ? { ...(draft.group ? { group: draft.group } : {}), questions: draft.questions } : {}
  return { kind: draft.kind, label: draft.label.trim(), shape: "fixed", tables: draft.tables ?? [], columns: [], ...asked, ...(draft.extras ? { extras: draft.extras } : {}) }
}

export type TableDesignerValues = z.input<typeof tableDesignerSchema>
