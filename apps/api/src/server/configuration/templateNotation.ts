import { canonicalJson } from "../documents/canonicalJson"
import { isList, isPhpArray, isRecord, list, mbStrlen, phpCount, phpString, phpTrim, record, type PhpRecord } from "./phpValues"
import { definitionError } from "./templateStyle"

const HEX = /^#[0-9a-fA-F]{6}$/
const PATH = /^(\{[a-z][a-z0-9_.]*\}|[a-z][a-z0-9_]*|\*)(\.(\{[a-z][a-z0-9_.]*\}|[a-z][a-z0-9_]*|\*))*$/
const NAME = /^[a-z][a-z0-9_]{0,40}$/

const ALIGNMENTS: Record<string, string> = { left: "izquierda", center: "centro", right: "derecha", justify: "justificado" }
const BORDERS: Record<string, string> = { thin: "fino", thick: "grueso", none: "ninguno" }
const ORIENTATIONS: Record<string, string> = { horizontal: "horizontal", vertical: "vertical" }
const LIST_STYLES: Record<string, string> = { bullet: "viñetas", number: "numerada" }
const LIST_TYPES: Record<string, string> = { bulletList: "lista_viñetas", orderedList: "lista_numerada" }
const ELEMENTS = ["parrafo", "tabla", "lista_viñetas", "lista_numerada", "tabla_definida", "repeticion", "grupo"]

const SLOTS: Record<string, string> = { campo: "value", propiedad: "prop", elemento: "item", contador: "counter", suma: "sum", conteo: "count", numeracion: "index" }
const SOURCES = ["texto", ...Object.keys(SLOTS), "variable", "respuesta", "salto_de_linea"]
const MARKS: Record<string, string> = { negrita: "bold", cursiva: "italic", subrayado: "underline" }
const MARK_KEYS = [...Object.keys(MARKS), "color_texto", "fuente", "tamaño_texto"]
const TEXT_STYLE: Record<string, string> = { color_texto: "color", fuente: "fontFamily", "tamaño_texto": "fontSize" }
const RESPONSE_KEYS: Record<string, string> = {
  id: "id",
  options: "opciones",
  value: "valor",
  required: "obligatoria",
  help: "ayuda",
  maxLength: "max_caracteres",
  minChoices: "min_elecciones",
  maxChoices: "max_elecciones",
  display: "mostrar_como",
  format: "con_formato",
  scaleMin: "minimo",
  scaleMax: "maximo",
  minLabel: "etiqueta_minimo",
  maxLabel: "etiqueta_maximo",
  singleLine: "una_linea",
  decimals: "con_decimales",
  textRule: "regla_texto",
  textValue: "valor_regla",
  textMessage: "mensaje_regla",
  minEntries: "min_respuestas",
  maxEntries: "max_respuestas",
  minValue: "valor_minimo",
  maxValue: "valor_maximo",
  table: "cuadricula",
  joinable: "se_puede_unir",
  showIf: "mostrar_si",
  customOptions: "opciones_propias",
}

const CONDITION_SOURCES: Record<string, string> = { campo: "value", propiedad: "prop", elemento: "item", variable: "variable" }
const CONDITION_TESTS: Record<string, string> = { es_igual_a: "equals", esta_vacio: "empty", es_cero: "zero" }

const REPEAT_KEYS = ["repetir_por", "alias", "repeticiones_minimas"]
const DIRECTIVE_KEYS = [...REPEAT_KEYS, "visible_si"]
const SPANS: [string, string][] = [
  ["colspan", "columnas_combinadas"],
  ["rowspan", "filas_combinadas"],
]
const STYLE_KEYS = ["es_encabezado", "fondo", ...["color_texto", "negrita", "cursiva", "subrayado", "fuente", "tamaño_texto"], "alineacion", "borde", "orientacion_texto", "color_texto_celda", "negrita_celda", "cursiva_celda"]
const COLOR_KEYS = ["fondo", "color_texto", "color_texto_celda"]
const MARKABLE = ["text", "variable", "slot", "response"]
const DESIGN_ELEMENTS = ["repeticion", "grupo"]
const DESIGN_ONLY = [...DIRECTIVE_KEYS, "color_alterno", ...Object.keys(SLOTS), "opcion", "marca", "tamaño_texto", "orientacion_texto"]
const WITHOUT_MARKS = Symbol("formatos anulados")
const CELL_KEYS = [...STYLE_KEYS, "estilo", ...SPANS.map(([, name]) => name), "anchos", ...DIRECTIVE_KEYS]

export type NotationNames = { colors: Record<string, string>; styles: Record<string, PhpRecord>; color: (hex: unknown) => unknown; style: (style: PhpRecord) => string | null }

export function isNotation(value: unknown): value is unknown[] {
  return isList(value) && value.some((item) => isRecord(item) && Object.prototype.hasOwnProperty.call(item, "tipo"))
}

function given(value: unknown, key: string): unknown {
  const found = record(value)[key]
  return found === undefined ? null : found
}

function inverse(map: Record<string, string>, spanish: string): string | undefined {
  return Object.entries(map).find(([, name]) => name === spanish)?.[0]
}

function oneOf(names: string[]): string {
  const quoted = names.map((name) => `«${name}»`)
  return `${quoted.slice(0, -1).join(", ")} o ${quoted[quoted.length - 1]}`
}

function objectOf(raw: unknown, where: string, what: string): PhpRecord {
  if (Array.isArray(raw) && raw.length === 0) return {}
  if (!isRecord(raw)) definitionError(`${where}: escriba ${what} como objeto.`)
  return raw
}

function itemsOf(raw: unknown, where: string): unknown[] {
  if (!isList(raw)) definitionError(`${where}: debe ser una lista.`)
  return raw
}

function onlyKeys(raw: PhpRecord, allowed: string[], where: string): void {
  const unknown = Object.keys(raw).filter((key) => !allowed.includes(key))
  if (unknown.length > 0) definitionError(`${where}: clave desconocida «${unknown.join("», «")}».`)
}

function pick(raw: PhpRecord, keys: string[]): PhpRecord {
  return Object.fromEntries(Object.entries(raw).filter(([key]) => keys.includes(key)))
}

function omit(raw: PhpRecord, keys: string[]): PhpRecord {
  return Object.fromEntries(Object.entries(raw).filter(([key]) => !keys.includes(key)))
}

function colorOf(raw: unknown, where: string): string {
  if (typeof raw !== "string" || !HEX.test(raw)) definitionError(`${where}: el color «${phpString(raw)}» no está en «colores».`)
  return raw
}

function wordOf(map: Record<string, string>, raw: unknown, where: string): string {
  const found = typeof raw === "string" ? inverse(map, raw) : undefined
  if (found === undefined) definitionError(`${where}: use ${oneOf(Object.values(map))}.`)
  return found
}

function sizeOf(raw: unknown, where: string): number {
  if (typeof raw !== "number" || raw < 6 || raw > 72 || !Number.isInteger(raw * 2)) definitionError(`${where}: el tamaño de letra va de 6 a 72 puntos, en pasos de 0.5.`)
  return raw
}

function flagOf(raw: unknown, where: string): boolean {
  if (typeof raw !== "boolean") definitionError(`${where}: debe ser true o false.`)
  return raw
}

export function notationCondition(condition: unknown): PhpRecord {
  const words: Record<string, string> = { ...swap(CONDITION_SOURCES), ...swap(CONDITION_TESTS) }
  return Object.fromEntries(Object.entries(record(condition)).map(([key, value]) => [words[key] ?? unwritable(`la condición «${key}»`), value]))
}

export function decodeCondition(raw: unknown, where: string): PhpRecord {
  const condition = objectOf(raw, where, "la condición")
  const keys = Object.keys(condition)
  const sources = keys.filter((key) => key in CONDITION_SOURCES)
  const tests = keys.filter((key) => key in CONDITION_TESTS)
  if (sources.length !== 1 || tests.length !== 1 || keys.length !== 2) {
    definitionError(`${where}: use un dato (${oneOf(Object.keys(CONDITION_SOURCES))}) y una prueba (${oneOf(Object.keys(CONDITION_TESTS))}).`)
  }
  const [source, test] = [sources[0], tests[0]]
  const path = condition[source]
  if (typeof path !== "string" || phpTrim(path) === "") definitionError(`${where}.${source}: escriba una ruta o una clave.`)
  if (test !== "es_igual_a") flagOf(condition[test], `${where}.${test}`)
  else if (condition[test] !== null && typeof condition[test] === "object") definitionError(`${where}.${test}: debe ser un texto, un número o null.`)
  return { [CONDITION_SOURCES[source]]: path, [CONDITION_TESTS[test]]: condition[test] }
}

function swap(map: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(map).map(([key, value]) => [value, key]))
}

function unwritable(what: string): never {
  throw new Error(`No se puede escribir ${what} en el JSON de la plantilla.`)
}

function directivesOf(attrs: unknown, repeatKey: string): PhpRecord {
  const written: PhpRecord = {}
  const repeat = given(attrs, "repeat")
  if (repeat !== null) {
    written[repeatKey] = given(repeat, "value")
    if (given(repeat, "as") !== null) written.alias = given(repeat, "as")
    if (given(repeat, "at_least") !== null) written.repeticiones_minimas = given(repeat, "at_least")
    if (given(repeat, "note") !== null) written.nota_en_plantilla = given(repeat, "note")
  }
  if (given(attrs, "when") !== null) written.visible_si = notationCondition(given(attrs, "when"))
  return written
}

function decodeDirectives(raw: PhpRecord, where: string, repeatKey = "repetir_por"): PhpRecord {
  const attrs: PhpRecord = {}
  const path = given(raw, repeatKey)
  const alias = given(raw, "alias")
  const atLeast = given(raw, "repeticiones_minimas")
  if (path !== null) {
    if (typeof path !== "string" || !PATH.test(path) || path.includes("*")) definitionError(`${where}.${repeatKey}: escriba una lista, sin *.`)
    const repeat: PhpRecord = { value: path }
    if (alias !== null) {
      if (typeof alias !== "string" || !NAME.test(alias)) definitionError(`${where}.alias: use minúsculas, números y _.`)
      repeat.as = alias
    }
    if (atLeast !== null) {
      if (typeof atLeast !== "number" || !Number.isInteger(atLeast) || atLeast < 0 || atLeast > 100) {
        definitionError(`${where}.repeticiones_minimas: debe ser un entero entre 0 y 100.`)
      }
      repeat.at_least = atLeast
    }
    attrs.repeat = repeat
  } else if (alias !== null || atLeast !== null) {
    definitionError(`${where}: «alias» y «repeticiones_minimas» van junto a «${repeatKey}».`)
  }
  if (given(raw, "visible_si") !== null) attrs.when = decodeCondition(raw.visible_si, `${where}.visible_si`)
  return attrs
}

function withAttrs(node: PhpRecord, attrs: PhpRecord): PhpRecord {
  return Object.keys(attrs).length === 0 ? node : { ...node, attrs: { ...record(node.attrs), ...attrs } }
}

function encodeMarks(marks: unknown, names: NotationNames): PhpRecord {
  const written: PhpRecord = {}
  for (const mark of list(marks ?? [])) {
    const type = phpString(given(mark, "type"))
    if (type === "textStyle") {
      for (const [name, internal] of Object.entries(TEXT_STYLE)) {
        const value = given(given(mark, "attrs"), internal)
        if (value !== null && (name !== "tamaño_texto" || typeof value === "number")) written[name] = name === "color_texto" ? names.color(value) : value
      }
    } else written[inverse(MARKS, type) ?? unwritable(`el formato «${type}»`)] = true
  }
  return written
}

function decodeMarks(raw: PhpRecord, where: string): PhpRecord[] {
  const marks: PhpRecord[] = []
  let style: PhpRecord | null = null
  for (const [key, value] of Object.entries(raw)) {
    if (key in MARKS) {
      if (flagOf(value, `${where}.${key}`)) marks.push({ type: MARKS[key] })
    } else if (key in TEXT_STYLE) {
      if (style === null) {
        style = {}
        marks.push({ type: "textStyle", attrs: style })
      }
      if (key === "color_texto") style.color = colorOf(value, `${where}.${key}`)
      else if (key === "tamaño_texto") style.fontSize = sizeOf(value, `${where}.${key}`)
      else style.fontFamily = value
    }
  }
  return marks
}

function encodeResponse(attrs: PhpRecord): PhpRecord {
  const written: PhpRecord = { respuesta: attrs.kind }
  const unknown = Object.keys(attrs).filter((key) => key !== "kind" && !(key in RESPONSE_KEYS))
  if (unknown.length > 0) unwritable(`la respuesta con «${unknown.join("», «")}»`)
  for (const [internal, name] of Object.entries(RESPONSE_KEYS)) {
    const value = given(attrs, internal)
    if (value === null) continue
    if (internal === "options") {
      if (phpCount(value) > 0) written[name] = Object.fromEntries(list(value).map((option) => [phpString(given(option, "const")), given(option, "title")]))
    } else if (internal === "value") {
      if (value !== "" && !(isPhpArray(value) && phpCount(value) === 0)) written[name] = value
    } else if (internal === "showIf") written[name] = { respuesta: given(value, "response"), opciones: given(value, "options") }
    else written[name] = value
  }
  return written
}

type Refusing = { [WITHOUT_MARKS]?: string[] }

function refusedMarks(raw: PhpRecord): string[] {
  return Object.keys(MARKS).filter((key) => raw[key] === false).map((key) => MARKS[key])
}

function refusing(node: PhpRecord, refused: string[]): PhpRecord {
  if (refused.length === 0) return node
  if (MARKABLE.includes(phpString(node.type))) return { ...node, [WITHOUT_MARKS]: [...((node as Refusing)[WITHOUT_MARKS] ?? []), ...refused] }
  return Array.isArray(node.content) ? { ...node, content: node.content.map((child) => refusing(record(child), refused)) } : node
}

function decodeResponse(raw: PhpRecord, where: string): PhpRecord {
  const attrs: PhpRecord = { kind: raw.respuesta }
  for (const [internal, name] of Object.entries(RESPONSE_KEYS)) {
    const value = given(raw, name)
    if (value === null) continue
    if (internal === "options") {
      const options = objectOf(value, `${where}.${name}`, "las opciones como {\"clave\": \"Texto\"}")
      attrs[internal] = Object.entries(options).map(([key, title]) => ({ const: key, title }))
    } else if (internal === "showIf") {
      const condition = objectOf(value, `${where}.${name}`, "la condición")
      onlyKeys(condition, ["respuesta", "opciones"], `${where}.${name}`)
      attrs[internal] = { response: given(condition, "respuesta"), options: given(condition, "opciones") }
    } else attrs[internal] = value
  }
  return attrs
}

function encodePiece(raw: unknown, names: NotationNames): PhpRecord {
  const node = record(raw)
  const attrs = record(node.attrs)
  const tail = { ...encodeMarks(node.marks, names), ...directivesOf(attrs, "repetir_por") }
  if (node.type === "text") return { texto: node.text, ...tail }
  if (node.type === "hardBreak") return { salto_de_linea: true, ...tail }
  if (node.type === "variable") {
    const style = given(attrs, "listStyle")
    return { variable: attrs.id, ...(style !== null ? { lista: LIST_STYLES[phpString(style)] ?? unwritable(`la lista «${phpString(style)}»`) } : {}), ...tail }
  }
  if (node.type === "response") return { ...encodeResponse(attrs), ...tail }
  if (node.type !== "slot") return unwritable(`el elemento «${phpString(node.type)}»`)
  const source = Object.keys(SLOTS).find((name) => given(attrs, SLOTS[name]) !== null) ?? unwritable("un dato sin origen")
  return {
    [source]: attrs[SLOTS[source]],
    ...(given(attrs, "option") !== null ? { opcion: attrs.option } : {}),
    ...(given(attrs, "mark") !== null ? { marca: attrs.mark } : {}),
    ...tail,
  }
}

function sourceKeys(source: string): string[] {
  const shared = [source, ...MARK_KEYS, ...DIRECTIVE_KEYS]
  if (source === "campo") return [...shared, "opcion", "marca"]
  if (source === "variable") return [...shared, "lista"]
  if (source === "respuesta") return [...shared, ...Object.values(RESPONSE_KEYS)]
  return shared
}

function sourceOf(raw: PhpRecord, where: string): string | null {
  const found = SOURCES.filter((source) => Object.prototype.hasOwnProperty.call(raw, source))
  if (found.length > 1) definitionError(`${where}: use una sola de estas claves por pieza: ${found.join(", ")}. Para juntar varias, use «contenido».`)
  return found[0] ?? null
}

function decodePiece(raw: PhpRecord, source: string, where: string): PhpRecord | null {
  onlyKeys(raw, sourceKeys(source), where)
  let node: PhpRecord
  if (source === "texto") {
    if (raw.texto === "" || raw.texto === null) return null
    if (typeof raw.texto !== "string") definitionError(`${where}.texto: escriba un texto.`)
    node = { type: "text", text: raw.texto }
  } else if (source === "salto_de_linea") node = { type: "hardBreak" }
  else if (source === "variable") {
    const style = given(raw, "lista")
    node = { type: "variable", attrs: { id: raw.variable, ...(style !== null ? { listStyle: wordOf(LIST_STYLES, style, `${where}.lista`) } : {}) } }
  } else if (source === "respuesta") node = { type: "response", attrs: decodeResponse(raw, where) }
  else node = { type: "slot", attrs: slotAttrs(raw, source, where) }
  const marks = decodeMarks(raw, where)
  const marked = marks.length === 0 ? node : { ...node, marks }
  return withAttrs(refusing(marked, refusedMarks(raw)), decodeDirectives(raw, where))
}

function slotAttrs(raw: PhpRecord, source: string, where: string): PhpRecord {
  const value = raw[source]
  if (source === "numeracion") {
    if (value !== true) definitionError(`${where}.numeracion: escriba true.`)
    return { index: true }
  }
  const many = source === "suma" || source === "conteo"
  if (typeof value !== "string" || !(source === "contador" ? NAME : PATH).test(value) || (value.includes("*") && !many)) {
    definitionError(`${where}.${source}: la ruta del dato no es válida.`)
  }
  const attrs: PhpRecord = { [SLOTS[source]]: value }
  for (const [name, internal] of [
    ["opcion", "option"],
    ["marca", "mark"],
  ]) {
    const extra = given(raw, name)
    if (extra === null) continue
    if (typeof extra !== "string" || extra === "" || mbStrlen(extra) > 40) definitionError(`${where}.${name}: debe ser un texto corto.`)
    attrs[internal] = extra
  }
  return attrs
}

function simpleParagraph(node: unknown): boolean {
  const attrs = record(given(node, "attrs") ?? {})
  return given(node, "type") === "paragraph" && (given(attrs, "textAlign") ?? "left") === "left" && given(attrs, "repeat") === null && given(attrs, "when") === null
}

function encodeInline(content: unknown, names: NotationNames): PhpRecord {
  const pieces = list(content ?? []).map((piece) => encodePiece(piece, names))
  if (pieces.length === 0) return {}
  const [first] = pieces
  const type = given(list(content)[0], "type")
  const plain = pieces.length === 1 && (type === "text" || type === "slot" || type === "variable") && Object.keys(first).every((key) => !MARK_KEYS.includes(key) && !DIRECTIVE_KEYS.includes(key))
  return plain ? first : { contenido: pieces }
}

function encodeHolder(blocks: unknown, names: NotationNames): PhpRecord {
  const nodes = list(blocks ?? [])
  if (nodes.length === 1 && simpleParagraph(nodes[0])) return encodeInline(given(nodes[0], "content"), names)
  return { contenido: encodeElements(nodes, names) }
}

function decodeInline(raw: PhpRecord, holderKeys: string[], where: string): PhpRecord[] {
  const rest = omit(raw, holderKeys)
  const source = sourceOf(rest, where)
  if (source !== null) {
    const piece = decodePiece(rest, source, where)
    return piece === null ? [] : [piece]
  }
  onlyKeys(rest, ["contenido"], where)
  if (given(rest, "contenido") === null) return []
  return itemsOf(rest.contenido, `${where}.contenido`).flatMap((item, index) => {
    const at = `${where}.contenido.${index}`
    const piece = objectOf(item, at, "cada pieza")
    const found = sourceOf(piece, at)
    if (found === null) definitionError(`${at}: use una de estas claves: ${SOURCES.join(", ")}.`)
    const node = decodePiece(piece, found, at)
    return node === null ? [] : [node]
  })
}

function paragraphOf(content: PhpRecord[]): PhpRecord {
  return content.length === 0 ? { type: "paragraph" } : { type: "paragraph", content }
}

function decodeHolder(raw: PhpRecord, holderKeys: string[], where: string): PhpRecord[] {
  if (isNotation(raw.contenido)) {
    onlyKeys(raw, [...holderKeys, "contenido"], where)
    return decodeElements(raw.contenido, `${where}.contenido`)
  }
  return [paragraphOf(decodeInline(raw, holderKeys, where))]
}

function cellOwnStyle(node: unknown): PhpRecord {
  const attrs = record(given(node, "attrs") ?? {})
  const style: PhpRecord = {}
  if (given(node, "type") === "tableHeader") style.es_encabezado = true
  if (given(attrs, "backgroundColor")) style.fondo = attrs.backgroundColor
  if (given(attrs, "textAlign")) style.alineacion = ALIGNMENTS[phpString(attrs.textAlign)] ?? unwritable("la alineación de una celda")
  if (given(attrs, "borderStyle")) style.borde = BORDERS[phpString(attrs.borderStyle)] ?? unwritable("el borde de una celda")
  if (given(attrs, "textOrientation") === "vertical") style.orientacion_texto = "vertical"
  if (given(attrs, "textColor")) style.color_texto_celda = attrs.textColor
  if (given(attrs, "bold") !== null) style.negrita_celda = Boolean(attrs.bold)
  if (given(attrs, "italic") !== null) style.cursiva_celda = Boolean(attrs.italic)
  return style
}

function formatMarks(raw: PhpRecord, where: string): PhpRecord[] {
  return decodeMarks(Object.fromEntries(MARK_KEYS.filter((key) => given(raw, key) !== null).map((key) => [key, raw[key]])), where)
}

function plainMarks(marks: unknown): PhpRecord[] {
  return list(marks ?? []).flatMap((mark) => {
    if (given(mark, "type") !== "textStyle") return [{ type: given(mark, "type") }]
    const attrs = Object.fromEntries(Object.entries(record(given(mark, "attrs") ?? {})).filter(([, value]) => value !== null))
    return Object.keys(attrs).length === 0 ? [] : [{ type: "textStyle", attrs }]
  })
}

function sharedFormat(node: unknown): PhpRecord {
  const blocks = list(given(node, "content") ?? [])
  if (blocks.length !== 1 || !simpleParagraph(blocks[0])) return {}
  const pieces = list(given(blocks[0], "content") ?? []).filter((piece) => MARKABLE.includes(phpString(given(piece, "type"))))
  if (pieces.length === 0) return {}
  const marks = plainMarks(given(pieces[0], "marks"))
  if (marks.length === 0 || pieces.some((piece) => canonicalJson(plainMarks(given(piece, "marks"))) !== canonicalJson(marks))) return {}
  const format: PhpRecord = {}
  for (const mark of marks) {
    if (mark.type === "textStyle") {
      const attrs = record(mark.attrs)
      for (const [name, internal] of Object.entries(TEXT_STYLE)) if (attrs[internal] !== undefined && (name !== "tamaño_texto" || typeof attrs[internal] === "number")) format[name] = attrs[internal]
    } else format[inverse(MARKS, phpString(mark.type)) ?? unwritable(`el formato «${phpString(mark.type)}»`)] = true
  }
  const ordered = Object.fromEntries(MARK_KEYS.filter((key) => format[key] !== undefined).map((key) => [key, format[key]]))
  const rebuilt = decodeMarks(
    Object.fromEntries(Object.entries(ordered).map(([key, value]) => [key, key === "color_texto" && !HEX.test(phpString(value)) ? unwritable("un color de texto") : value])),
    "estilo",
  )
  return canonicalJson(rebuilt) === canonicalJson(marks) ? ordered : {}
}

function withoutMarks(blocks: unknown): unknown[] {
  return list(blocks ?? []).map((block) => ({
    ...record(block),
    content: list(given(block, "content") ?? []).map((piece) => omit(record(piece), ["marks"])),
  }))
}

function formatted(node: PhpRecord, marks: PhpRecord[]): PhpRecord {
  if (MARKABLE.includes(phpString(node.type))) {
    const own = list(node.marks ?? []).map(record)
    const refused = (node as Refusing)[WITHOUT_MARKS] ?? []
    const wanted = marks.filter((mark) => !refused.includes(phpString(mark.type)))
    const merged = wanted.map((mark) => {
      const mine = own.find((item) => item.type === mark.type)
      return mine === undefined ? mark : mine.type === "textStyle" ? { ...mine, attrs: { ...record(mark.attrs), ...record(mine.attrs) } } : mine
    })
    const all = [...merged, ...own.filter((item) => !wanted.some((mark) => mark.type === item.type))]
    return all.length === 0 ? node : { ...node, marks: all }
  }
  return Array.isArray(node.content) ? { ...node, content: node.content.map((child) => formatted(record(child), marks)) } : node
}

function encodeCell(raw: unknown, names: NotationNames): PhpRecord {
  const attrs = record(given(raw, "attrs") ?? {})
  const format = sharedFormat(raw)
  const style = { ...cellOwnStyle(raw), ...format }
  const content = given(raw, "content")
  const written: PhpRecord = encodeHolder(Object.keys(format).length > 0 ? withoutMarks(content) : content, names)
  const name = Object.keys(style).length > 0 ? names.style(style) : null
  if (name !== null) written.estilo = name
  for (const [internal, spanish] of SPANS) if (Number(given(attrs, internal) ?? 1) > 1) written[spanish] = attrs[internal]
  const widths = given(attrs, "colwidth")
  if (widths !== null && phpCount(widths) > 0) written.anchos = widths
  const complete = { ...written, ...directivesOf(attrs, "repetir_por") }
  return Object.keys(complete).length === 0 ? { texto: "" } : complete
}

function decodeCell(raw: unknown, where: string): PhpRecord {
  const cell = objectOf(raw, where, "cada celda")
  if (given(cell, "estilo") !== null) definitionError(`${where}.estilo: el estilo «${phpString(cell.estilo)}» no está en «estilos».`)
  const attrs: PhpRecord = {}
  for (const [internal, name] of SPANS) attrs[internal] = given(cell, name) ?? 1
  if (given(cell, "anchos") !== null) attrs.colwidth = cell.anchos
  if (given(cell, "fondo") !== null) attrs.backgroundColor = colorOf(cell.fondo, `${where}.fondo`)
  if (given(cell, "color_texto_celda") !== null) attrs.textColor = colorOf(cell.color_texto_celda, `${where}.color_texto_celda`)
  if (given(cell, "negrita_celda") !== null) attrs.bold = flagOf(cell.negrita_celda, `${where}.negrita_celda`)
  if (given(cell, "cursiva_celda") !== null) attrs.italic = flagOf(cell.cursiva_celda, `${where}.cursiva_celda`)
  if (given(cell, "alineacion") !== null) attrs.textAlign = wordOf(ALIGNMENTS, cell.alineacion, `${where}.alineacion`)
  if (given(cell, "borde") !== null) attrs.borderStyle = wordOf(BORDERS, cell.borde, `${where}.borde`)
  if (given(cell, "orientacion_texto") !== null && wordOf(ORIENTATIONS, cell.orientacion_texto, `${where}.orientacion_texto`) === "vertical") attrs.textOrientation = "vertical"
  const header = given(cell, "es_encabezado") !== null && flagOf(cell.es_encabezado, `${where}.es_encabezado`)
  const marks = formatMarks(cell, where)
  const content = decodeHolder(cell, CELL_KEYS, where).map((block) => refusing(block, refusedMarks(cell)))
  const node = { type: header ? "tableHeader" : "tableCell", attrs, content: marks.length === 0 ? content : content.map((block) => formatted(block, marks)) }
  return withAttrs(node, decodeDirectives(cell, where))
}

function encodeRow(raw: unknown, names: NotationNames): PhpRecord {
  const attrs = given(raw, "attrs") ?? {}
  const band = given(attrs, "band")
  return {
    ...directivesOf(attrs, "repetir_por"),
    ...(band !== null ? { color_alterno: names.color(band) } : {}),
    celdas: list(given(raw, "content") ?? []).map((cell) => encodeCell(cell, names)),
  }
}

function decodeRow(raw: unknown, where: string): PhpRecord {
  const row = objectOf(raw, where, "cada fila")
  onlyKeys(row, [...DIRECTIVE_KEYS, "color_alterno", "celdas"], where)
  const cells = itemsOf(given(row, "celdas") ?? [], `${where}.celdas`).map((cell, index) => decodeCell(cell, `${where}.celdas.${index}`))
  const band = given(row, "color_alterno")
  const attrs = { ...decodeDirectives(row, where), ...(band !== null ? { band: colorOf(band, `${where}.color_alterno`) } : {}) }
  return withAttrs({ type: "tableRow", content: cells }, attrs)
}

function encodeElement(raw: unknown, names: NotationNames): PhpRecord {
  const node = record(raw)
  const attrs = record(node.attrs ?? {})
  const directives = directivesOf(attrs, "repetir_por")
  if (node.type === "paragraph") {
    const align = given(attrs, "textAlign") ?? "left"
    return {
      tipo: "parrafo",
      ...(align !== "left" ? { alineacion: ALIGNMENTS[phpString(align)] ?? unwritable("la alineación de un párrafo") } : {}),
      ...directives,
      ...encodeInline(node.content, names),
    }
  }
  if (node.type === "table") return { tipo: "tabla", ...directives, filas: list(node.content ?? []).map((row) => encodeRow(row, names)) }
  const listType = LIST_TYPES[phpString(node.type)]
  if (listType !== undefined) {
    const elements = list(node.content ?? []).map((item) => {
      const written = { ...encodeHolder(given(item, "content"), names), ...directivesOf(given(item, "attrs") ?? {}, "repetir_por") }
      return Object.keys(written).length === 0 ? { texto: "" } : written
    })
    return { tipo: listType, ...directives, elementos: elements }
  }
  if (node.type === "documentBlock") {
    const props = given(attrs, "props")
    const value = given(attrs, "value")
    return {
      tipo: "tabla_definida",
      tabla: attrs.kind,
      ...(props !== null && phpCount(props) > 0 ? { propiedades: props } : {}),
      ...(value !== null && phpCount(value) > 0 ? { datos: value } : {}),
    }
  }
  if (node.type !== "group") return unwritable(`el elemento «${phpString(node.type)}»`)
  const repeated = given(attrs, "repeat") !== null
  return { tipo: repeated ? "repeticion" : "grupo", ...directivesOf(attrs, "por"), contenido: encodeElements(list(node.content ?? []), names) }
}

export function encodeElements(nodes: unknown[], names: NotationNames): PhpRecord[] {
  return nodes.map((node) => encodeElement(node, names))
}

function decodeElement(raw: unknown, where: string): PhpRecord {
  const element = objectOf(raw, where, "cada elemento")
  const type = given(element, "tipo")
  if (type === null) definitionError(`${where}.tipo: escriba el tipo del elemento: ${oneOf(ELEMENTS)}.`)
  if (typeof type !== "string" || !ELEMENTS.includes(type)) definitionError(`${where}.tipo: «${phpString(type)}» no es un elemento. Use ${oneOf(ELEMENTS)}.`)
  if (type === "parrafo") {
    const keys = ["tipo", "alineacion", ...DIRECTIVE_KEYS]
    const align = given(element, "alineacion")
    const attrs = { ...(align !== null ? { textAlign: wordOf(ALIGNMENTS, align, `${where}.alineacion`) } : {}), ...decodeDirectives(element, where) }
    return withAttrs(paragraphOf(decodeInline(element, keys, where)), attrs)
  }
  if (type === "tabla") {
    onlyKeys(element, ["tipo", ...DIRECTIVE_KEYS, "filas"], where)
    const rows = itemsOf(given(element, "filas") ?? [], `${where}.filas`).map((row, index) => decodeRow(row, `${where}.filas.${index}`))
    return withAttrs({ type: "table", content: rows }, decodeDirectives(element, where))
  }
  if (type === "lista_viñetas" || type === "lista_numerada") {
    onlyKeys(element, ["tipo", ...DIRECTIVE_KEYS, "elementos"], where)
    const items = itemsOf(given(element, "elementos") ?? [], `${where}.elementos`).map((item, index) => {
      const at = `${where}.elementos.${index}`
      const holder = objectOf(item, at, "cada elemento de la lista")
      return withAttrs({ type: "listItem", content: decodeHolder(holder, DIRECTIVE_KEYS, at) }, decodeDirectives(holder, at))
    })
    return withAttrs({ type: inverse(LIST_TYPES, type), content: items }, decodeDirectives(element, where))
  }
  if (type === "tabla_definida") {
    onlyKeys(element, ["tipo", "tabla", "propiedades", "datos"], where)
    return { type: "documentBlock", attrs: { kind: given(element, "tabla"), props: given(element, "propiedades") ?? [], value: given(element, "datos") ?? [] } }
  }
  const repeat = type === "repeticion"
  onlyKeys(element, ["tipo", ...(repeat ? ["por", "alias", "repeticiones_minimas", "nota_en_plantilla"] : []), "visible_si", "contenido"], where)
  if (repeat && given(element, "por") === null) definitionError(`${where}.por: escriba la lista que se repite.`)
  const node = { type: "group", content: decodeElements(given(element, "contenido") ?? [], `${where}.contenido`) }
  const attrs = decodeDirectives(element, where, "por")
  const note = given(element, "nota_en_plantilla")
  if (note !== null) {
    if (typeof note !== "string" || phpTrim(note) === "" || mbStrlen(note) > 300) definitionError(`${where}.nota_en_plantilla: escriba un texto de hasta 300 caracteres.`)
    attrs.repeat = { ...record(attrs.repeat), note }
  }
  return withAttrs(node, attrs)
}

export function decodeElements(raw: unknown, where: string): PhpRecord[] {
  return itemsOf(raw, where).map((element, index) => decodeElement(element, `${where}.${index}`))
}

function designKey(raw: unknown, where: string): void {
  const found = Object.keys(record(raw)).find((key) => DESIGN_ONLY.includes(key))
  if (found !== undefined) definitionError(`${where}.${found}: solo se usa en el diseño de una tabla.`)
}

function designHolder(raw: unknown, where: string): void {
  designKey(raw, where)
  const content = given(raw, "contenido")
  if (isNotation(content)) withoutDesignParts(content, `${where}.contenido`)
  else list(content ?? []).forEach((piece, index) => designKey(piece, `${where}.contenido.${index}`))
}

function withoutDesignParts(elements: unknown, where: string): void {
  list(elements).forEach((element, index) => {
    const at = `${where}.${index}`
    if (DESIGN_ELEMENTS.includes(phpString(given(element, "tipo")))) definitionError(`${at}.tipo: solo se usa en el diseño de una tabla.`)
    designHolder(element, at)
    list(given(element, "filas") ?? []).forEach((row, position) => {
      designKey(row, `${at}.filas.${position}`)
      list(given(row, "celdas") ?? []).forEach((cell, column) => designHolder(cell, `${at}.filas.${position}.celdas.${column}`))
    })
    list(given(element, "elementos") ?? []).forEach((item, position) => designHolder(item, `${at}.elementos.${position}`))
  })
}

export function decodeContent(raw: unknown, where: string): PhpRecord[] {
  withoutDesignParts(raw, where)
  return decodeElements(raw, where)
}

const HUES: [number, string][] = [
  [15, "rojo"],
  [45, "naranja"],
  [70, "amarillo"],
  [165, "verde"],
  [195, "turquesa"],
  [255, "azul"],
  [290, "morado"],
  [345, "rosado"],
  [360, "rojo"],
]

function colorName(hex: string): string {
  const [red, green, blue] = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255)
  const high = Math.max(red, green, blue)
  const low = Math.min(red, green, blue)
  const light = (high + low) / 2
  const spread = high - low
  const saturation = spread === 0 ? 0 : spread / (1 - Math.abs(2 * light - 1))
  if (saturation < 0.12) {
    if (light >= 0.97) return "blanco"
    if (light <= 0.08) return "negro"
    if (light >= 0.7) return "gris_claro"
    return light <= 0.4 ? "gris_oscuro" : "gris"
  }
  const turn = high === red ? ((green - blue) / spread + 6) % 6 : high === green ? (blue - red) / spread + 2 : (red - green) / spread + 4
  const hue = HUES.find(([limit]) => turn * 60 < limit)?.[1] ?? "rojo"
  if (light >= 0.88) return `${hue}_muy_claro`
  if (light >= 0.7) return `${hue}_claro`
  if (light <= 0.22) return `${hue}_muy_oscuro`
  return light <= 0.45 ? `${hue}_oscuro` : hue
}

type Count = Map<string, number>

function add(counts: Count, key: string): void {
  counts.set(key, (counts.get(key) ?? 0) + 1)
}

function blankCell(node: unknown): boolean {
  return list(given(node, "content") ?? []).every((block) => given(block, "type") === "paragraph" && phpCount(given(block, "content") ?? []) === 0)
}

function gather(node: unknown, colors: Count, styles: Count, blank: Count): void {
  if (!isRecord(node)) return
  const type = node.type
  if (type === "tableCell" || type === "tableHeader") {
    const format = sharedFormat(node)
    const style = { ...cellOwnStyle(node), ...format }
    if (Object.keys(style).length > 0) add(blankCell(node) ? blank : styles, canonicalJson(style))
    for (const key of COLOR_KEYS) if (typeof style[key] === "string") add(colors, style[key])
  }
  const band = given(given(node, "attrs"), "band")
  if (typeof band === "string") add(colors, band)
  for (const mark of list(given(node, "marks") ?? [])) {
    const color = given(given(mark, "attrs"), "color")
    if (typeof color === "string") add(colors, color)
  }
  if (type !== "documentBlock") for (const child of list(node.content ?? [])) gather(child, colors, styles, blank)
}

function byUse(counts: Count): string[] {
  return [...counts.keys()].sort((left, right) => counts.get(right)! - counts.get(left)! || (left < right ? -1 : left > right ? 1 : 0))
}

function unused(taken: Set<string>, wanted: string): string {
  let name = wanted
  for (let number = 2; taken.has(name); number++) name = `${wanted}_${number}`
  taken.add(name)
  return name
}

function ownPart(style: PhpRecord): PhpRecord {
  return omit(style, MARK_KEYS)
}

const ALIGNMENT_WORDS: Record<string, string> = { izquierda: "izquierda", centro: "centrado", derecha: "derecha", justificado: "justificado" }
const BORDER_WORDS: Record<string, string> = { fino: "borde_fino", grueso: "borde_grueso", ninguno: "sin_borde" }

function styleWords(style: PhpRecord, base: PhpRecord, color: (hex: unknown) => unknown): string[] {
  return STYLE_KEYS.filter((key) => key !== "es_encabezado" && style[key] !== base[key]).map((key) => {
    const value = style[key]
    if (key === "fondo") return value === undefined ? "sin_fondo" : `fondo_${phpString(color(value))}`
    if (key === "color_texto") return value === undefined ? "letra_normal" : `letra_${phpString(color(value))}`
    if (key === "color_texto_celda") return value === undefined ? "sin_letra_de_celda" : `letra_de_celda_${phpString(color(value))}`
    if (key === "fuente") return value === undefined ? "fuente_normal" : `fuente_${phpString(value).toLowerCase().replace(/ /g, "_")}`
    if (key === "tamaño_texto") return value === undefined ? "tamaño_normal" : `tamaño_${phpString(value).replace(".", "_")}`
    if (key === "negrita_celda" || key === "cursiva_celda") return value === undefined ? `sin_${key}` : value === true ? key : `${key}_desactivada`
    if (key === "negrita" || key === "cursiva" || key === "subrayado") return value === true ? key : `sin_${key}`
    if (key === "alineacion") return value === undefined ? "sin_alinear" : ALIGNMENT_WORDS[phpString(value)]
    if (key === "orientacion_texto") return value === undefined ? "texto_horizontal" : `texto_${phpString(value)}`
    return value === undefined ? "borde_normal" : BORDER_WORDS[phpString(value)]
  })
}

function styleName(style: PhpRecord, taken: Set<string>, color: (hex: unknown) => unknown): string {
  const header = style.es_encabezado === true
  const main: string[] = header ? ["encabezado"] : []
  if (style.fondo !== undefined) main.push(`${header ? "" : "fondo_"}${phpString(color(style.fondo))}`)
  if (style.alineacion !== undefined && !(header && style.alineacion === "centro")) main.push(ALIGNMENT_WORDS[phpString(style.alineacion)])
  const rest = styleWords(omit(style, ["fondo", "alineacion"]), {}, color)
  const short = (main.length > 0 ? main : rest).join("_")
  return unused(taken, taken.has(short) && main.length > 0 ? [...main, ...rest].join("_") : short)
}

export function notationNames(documents: unknown[], extraColors: unknown[] = []): NotationNames {
  const colorCounts: Count = new Map()
  const styleCounts: Count = new Map()
  const blankCounts: Count = new Map()
  for (const document of documents) gather(document, colorCounts, styleCounts, blankCounts)
  const aliases = new Map<string, string>()
  for (const [key, count] of [...blankCounts]) {
    if (styleCounts.has(key)) continue
    const match = byUse(styleCounts).find((used) => canonicalJson(ownPart(JSON.parse(used) as PhpRecord)) === key)
    if (match === undefined) styleCounts.set(key, count)
    else aliases.set(key, match)
  }
  for (const color of extraColors) if (typeof color === "string" && HEX.test(color)) add(colorCounts, color)
  const takenColors = new Set<string>()
  const colorByHex = new Map(byUse(colorCounts).map((hex) => [hex, unused(takenColors, colorName(hex))]))
  const color = (hex: unknown): unknown => (typeof hex === "string" ? (colorByHex.get(hex) ?? hex) : hex)

  const ordered = byUse(styleCounts).map((key) => ({ key, style: JSON.parse(key) as PhpRecord }))
  const takenStyles = new Set<string>()
  const styleByKey = new Map(ordered.map(({ key, style }) => [key, styleName(style, takenStyles, color)]))
  const written = (style: PhpRecord): PhpRecord =>
    Object.fromEntries(STYLE_KEYS.filter((key) => style[key] !== undefined).map((key) => [key, COLOR_KEYS.includes(key) ? color(style[key]) : style[key]]))
  const sorted = <T>(entries: [string, T][]): Record<string, T> => Object.fromEntries(entries.sort(([left], [right]) => (left < right ? -1 : 1)))
  return {
    colors: sorted([...colorByHex].map(([hex, name]) => [name, hex])),
    styles: sorted(ordered.map(({ key, style }) => [styleByKey.get(key)!, written(style)])),
    color,
    style: (style) => {
      const key = canonicalJson(style)
      return styleByKey.get(aliases.get(key) ?? key) ?? unwritable("un estilo sin nombre")
    },
  }
}

function styleProblem(style: unknown, colors: PhpRecord): string | null {
  if (!isRecord(style)) return "escriba el estilo como objeto."
  const unknown = Object.keys(style).filter((key) => !STYLE_KEYS.includes(key))
  if (unknown.length > 0) return `clave desconocida «${unknown.join("», «")}».`
  for (const [key, value] of Object.entries(style)) {
    if (COLOR_KEYS.includes(key)) {
      if (typeof value !== "string" || !(HEX.test(value) || Object.prototype.hasOwnProperty.call(colors, value))) return `el color «${phpString(value)}» no está en «colores».`
    } else if (key === "fuente") {
      if (typeof value !== "string") return "«fuente» debe ser el nombre de una letra."
    } else if (key === "tamaño_texto") {
      if (typeof value !== "number" || value < 6 || value > 72 || !Number.isInteger(value * 2)) return "«tamaño_texto» va de 6 a 72 puntos, en pasos de 0.5."
    } else if (key === "alineacion" || key === "borde" || key === "orientacion_texto") {
      const words = Object.values(key === "alineacion" ? ALIGNMENTS : key === "borde" ? BORDERS : ORIENTATIONS)
      if (!words.includes(value as string)) return `«${key}» debe ser ${oneOf(words)}.`
    } else if (typeof value !== "boolean") return `«${key}» debe ser true o false.`
  }
  return null
}

export function catalogProblems(input: PhpRecord): { path: string; message: string }[] {
  const problems: { path: string; message: string }[] = []
  for (const name of ["colores", "estilos"]) {
    const catalog = input[name]
    if (catalog === undefined) continue
    if (!isRecord(catalog) && !(Array.isArray(catalog) && catalog.length === 0)) problems.push({ path: name, message: `«${name}» debe ser un objeto con un nombre por cada entrada.` })
  }
  const colors = record(input.colores ?? {})
  for (const [name, hex] of Object.entries(colors)) {
    if (typeof hex !== "string" || !HEX.test(hex)) problems.push({ path: `colores.${name}`, message: "escriba un color como #RRGGBB." })
  }
  for (const [name, style] of Object.entries(record(input.estilos ?? {}))) {
    const message = styleProblem(style, colors)
    if (message !== null) problems.push({ path: `estilos.${name}`, message })
  }
  return problems
}

type Resolver = { color: (value: unknown) => unknown; style: (name: unknown) => PhpRecord | null }

function each(value: unknown, change: (item: unknown) => unknown): unknown {
  return Array.isArray(value) ? value.map(change) : value
}

function withColors(raw: PhpRecord, keys: string[], resolve: Resolver): PhpRecord {
  const changed = { ...raw }
  for (const key of keys) if (changed[key] !== undefined) changed[key] = resolve.color(changed[key])
  return changed
}

function resolveHolder(raw: unknown, resolve: Resolver): unknown {
  if (!isRecord(raw)) return raw
  const holder = withColors(raw, COLOR_KEYS, resolve)
  if (holder.contenido !== undefined) {
    holder.contenido = isNotation(holder.contenido) ? resolveElements(holder.contenido, resolve) : each(holder.contenido, (piece) => (isRecord(piece) ? withColors(piece, ["color_texto"], resolve) : piece))
  }
  return holder
}

function resolveCell(raw: unknown, resolve: Resolver): unknown {
  if (!isRecord(raw)) return raw
  const style = raw.estilo === undefined ? null : resolve.style(raw.estilo)
  return resolveHolder(style === null ? raw : { ...style, ...omit(raw, ["estilo"]) }, resolve)
}

function resolveElements(value: unknown, resolve: Resolver): unknown {
  return each(value, (raw) => {
    if (!isRecord(raw)) return raw
    if (raw.tipo === "parrafo") return resolveHolder(raw, resolve)
    const element = { ...raw }
    if (element.filas !== undefined) {
      element.filas = each(element.filas, (row) => {
        if (!isRecord(row)) return row
        const changed = withColors(row, ["color_alterno"], resolve)
        if (changed.celdas !== undefined) changed.celdas = each(changed.celdas, (cell) => resolveCell(cell, resolve))
        return changed
      })
    }
    if (element.elementos !== undefined) element.elementos = each(element.elementos, (item) => resolveHolder(item, resolve))
    if (element.contenido !== undefined) element.contenido = resolveElements(element.contenido, resolve)
    return element
  })
}

function resolverOf(input: PhpRecord): Resolver {
  const colors = record(input.colores ?? {})
  const styles = record(input.estilos ?? {})
  const own = (catalog: PhpRecord, name: unknown): unknown => (typeof name === "string" && Object.prototype.hasOwnProperty.call(catalog, name) ? catalog[name] : undefined)
  return {
    color: (value) => {
      const found = own(colors, value)
      return typeof found === "string" && HEX.test(found) ? found : value
    },
    style: (name) => {
      const found = own(styles, name)
      return found !== undefined && styleProblem(found, colors) === null ? pick(record(found), STYLE_KEYS) : null
    },
  }
}

export function withoutCatalogs(input: PhpRecord): PhpRecord {
  const resolve = resolverOf(input)
  let result: PhpRecord = { ...input }
  if (isPhpArray(result.sections)) {
    const section = (raw: unknown): unknown => {
      if (!isRecord(raw) || !Array.isArray(raw.fields)) return raw
      return { ...raw, fields: raw.fields.map((field) => (isRecord(field) && isNotation(field.content) ? { ...field, content: resolveElements(field.content, resolve) } : field)) }
    }
    result.sections = each(result.sections, section)
  }
  if (isRecord(result.blocks)) {
    result.blocks = Object.fromEntries(
      Object.entries(result.blocks).map(([kind, block]) => [kind, isRecord(block) && isNotation(block.diseño) ? { ...block, diseño: resolveElements(block.diseño, resolve) } : block]),
    )
  }
  if (isRecord(result.document) && isRecord(result.document.colors)) {
    result.document = { ...result.document, colors: Object.fromEntries(Object.entries(result.document.colors).map(([key, value]) => [key, resolve.color(value)])) }
  }
  if (catalogProblems(input).length === 0) result = omit(result, ["colores", "estilos"])
  return result
}
