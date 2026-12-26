import { splitCellKey, type CellTexts, type PrintedCopy } from "@silabos/shared/lib/sheetTable"
import { XMLSerializer, type Document, type Element, type Node } from "@xmldom/xmldom"
import JSZip from "jszip"
import { isRecord, list, record, type PhpRecord } from "../../configuration/phpValues"
import { BODY, controlsOf, elementsOf, fieldOf, keepOwnMargins, marginParts, shownRun, tableQuestion, WORD, wordChild, wordValue, xmlOf } from "../../configuration/templateDocx"
import { imageInfo } from "./imageInfo"

export type DocxValues = {
  answers: Map<string, PhpRecord[]>
  tables: Map<string, PrintedCopy[]>
  variables: Record<string, string>
  logo: Buffer | null
  images?: Record<string, Buffer>
  hidden?: ReadonlySet<string>
}

type Style = { bold?: boolean; italic?: boolean; underline?: boolean; color?: string; font?: string }
type Scope = { doc: Document; run: Element | null; paragraph: Element | null; width: number }

export const FACULTY_LOGO = "logo_facultad"
const DRAWING = "http://schemas.openxmlformats.org/drawingml/2006/main"
const DRAWING_FRAME = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
const RELATION = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
const PACKAGE_RELATIONS = "http://schemas.openxmlformats.org/package/2006/relationships"
const IMAGE_RELATION = `${RELATION}/image`
const SETTINGS = "word/settings.xml"
const CONTENT_TYPES = "[Content_Types].xml"
const PAGE_WIDTH = 9406
const INDENT = 360
const BORDERS = ["top", "left", "bottom", "right", "insideH", "insideV"]
const RUN_ORDER = ["rStyle", "rFonts", "b", "bCs", "i", "iCs", "caps", "smallCaps", "strike", "dstrike", "outline", "shadow", "emboss", "imprint", "noProof", "snapToGrid", "vanish", "webHidden", "color", "spacing", "w", "kern", "position", "sz", "szCs", "highlight", "u", "effect", "bdr", "shd", "fitText", "vertAlign", "rtl", "cs", "em", "lang"]
export const PARAGRAPH_ORDER = ["pStyle", "keepNext", "keepLines", "pageBreakBefore", "framePr", "widowControl", "numPr", "suppressLineNumbers", "pBdr", "shd", "tabs", "suppressAutoHyphens", "kinsoku", "wordWrap", "overflowPunct", "topLinePunct", "autoSpaceDE", "autoSpaceDN", "bidi", "adjustRightInd", "snapToGrid", "spacing", "ind", "contextualSpacing", "mirrorIndents", "suppressOverlap", "jc", "textDirection", "textAlignment", "textboxTightWrap", "outlineLvl", "divId", "cnfStyle", "rPr", "sectPr", "pPrChange"]
const CELL_ORDER = ["cnfStyle", "tcW", "gridSpan", "hMerge", "vMerge", "tcBorders", "shd", "noWrap", "tcMar", "textDirection", "tcFitText", "vAlign", "hideMark"]
export const ALIGNMENTS: Record<string, string> = { center: "center", right: "right", justify: "both" }

const nodes = (value: unknown): PhpRecord[] => list(value ?? []).filter(isRecord).map(record)
const attrsOf = (node: PhpRecord): PhpRecord => (isRecord(node.attrs) ? node.attrs : {})
const isWord = (node: Node | null, name: string): node is Element => node !== null && node.nodeType === 1 && (node as Element).namespaceURI === WORD && (node as Element).localName === name
const wholeNumber = (value: unknown, fallback: number): number => (typeof value === "number" && Number.isInteger(value) && value > 0 ? value : fallback)

function childrenOf(node: Node): Node[] {
  const children: Node[] = []
  for (let child = node.firstChild; child !== null; child = child.nextSibling) children.push(child)
  return children
}

function copied(node: Node, doc: Document): Node {
  if (node.nodeType !== 1) return node.cloneNode(true)
  const element = node as Element
  const copy = doc.createElementNS(element.namespaceURI, element.tagName)
  for (let index = 0; index < element.attributes.length; index++) {
    const attribute = element.attributes.item(index)!
    copy.setAttributeNS(attribute.namespaceURI, attribute.name, attribute.value)
  }
  for (let child = element.firstChild; child !== null; child = child.nextSibling) copy.appendChild(copied(child, doc))
  return copy
}

const copiedElement = (element: Element, doc: Document): Element => copied(element, doc) as Element

export function closest(node: Node, name: string): Element | null {
  for (let parent = node.parentNode; parent !== null; parent = parent.parentNode) if (isWord(parent, name)) return parent
  return null
}

function attached(node: Node): boolean {
  let parent: Node | null = node
  while (parent !== null && parent.nodeType !== 9) parent = parent.parentNode
  return parent !== null
}

export function word(doc: Document, name: string, attributes: Record<string, string | number> = {}, children: Node[] = []): Element {
  const element = doc.createElementNS(WORD, `w:${name}`)
  for (const [key, value] of Object.entries(attributes)) element.setAttributeNS(WORD, `w:${key}`, String(value))
  for (const child of children) element.appendChild(child)
  return element
}

export function put(properties: Element, order: string[], child: Element): void {
  const name = child.localName ?? ""
  const held = wordChild(properties, name)
  if (held !== null) properties.removeChild(held)
  const place = order.indexOf(name)
  const next = childrenOf(properties).find((other) => other.nodeType === 1 && order.indexOf((other as Element).localName ?? "") > place)
  properties.insertBefore(child, next ?? null)
}

function drop(properties: Element, names: string[]): Element {
  for (const name of names) {
    const child = wordChild(properties, name)
    if (child !== null) properties.removeChild(child)
  }
  return properties
}

const hex = (color: unknown): string | undefined => (typeof color === "string" && /^#?[0-9a-f]{6}$/i.test(color) ? color.replace("#", "") : undefined)

function styleOf(marks: unknown, base: Style): Style {
  return nodes(marks).reduce<Style>((style, mark) => {
    if (mark.type === "bold") return { ...style, bold: base.bold ?? true }
    if (mark.type === "italic") return { ...style, italic: base.italic ?? true }
    if (mark.type === "underline") return { ...style, underline: true }
    if (mark.type !== "textStyle") return style
    const { color, fontFamily } = attrsOf(mark)
    return { ...style, ...(hex(color) && !base.color ? { color: hex(color) } : {}), ...(typeof fontFamily === "string" ? { font: fontFamily } : {}) }
  }, base)
}

function runProperties({ doc, run }: Scope, style: Style): Element {
  const properties = run === null ? word(doc, "rPr") : (copiedElement(run, doc))
  for (const [names, value] of [[["b", "bCs"], style.bold], [["i", "iCs"], style.italic]] as const) {
    if (value !== undefined) for (const name of names) put(properties, RUN_ORDER, word(doc, name, value ? {} : { val: "0" }))
  }
  if (style.underline) put(properties, RUN_ORDER, word(doc, "u", { val: "single" }))
  if (style.color) put(properties, RUN_ORDER, word(doc, "color", { val: style.color }))
  if (style.font) put(properties, RUN_ORDER, word(doc, "rFonts", { ascii: style.font, hAnsi: style.font, cs: style.font }))
  return properties
}

function textRuns(scope: Scope, text: string, style: Style): Element[] {
  return text.split(/\r\n|\n/).flatMap((line, index) => {
    const parts: Element[] = []
    if (index > 0) parts.push(word(scope.doc, "br"))
    if (line !== "") {
      const content = word(scope.doc, "t", {}, [scope.doc.createTextNode(line)])
      content.setAttributeNS("http://www.w3.org/XML/1998/namespace", "xml:space", "preserve")
      parts.push(content)
    }
    return parts.length > 0 ? [word(scope.doc, "r", {}, [runProperties(scope, style), ...parts])] : []
  })
}

function inlineRuns(scope: Scope, content: PhpRecord[], style: Style = {}): Element[] {
  return content.flatMap((node) => {
    if (node.type === "hardBreak") return textRuns(scope, "\n", style)
    return node.type === "text" && typeof node.text === "string" ? textRuns(scope, node.text, styleOf(node.marks, style)) : []
  })
}

function paragraphOf(scope: Scope, properties: Element, runs: Node[]): Element {
  return word(scope.doc, "p", {}, [properties, ...runs])
}

function paragraphProperties({ doc, paragraph }: Scope): Element {
  return paragraph === null ? word(doc, "pPr") : drop(copiedElement(paragraph, doc), ["sectPr"])
}

function indentOf({ paragraph }: Scope): number {
  const indent = paragraph === null ? null : wordChild(paragraph, "ind")
  const left = indent === null ? 0 : Number(indent.getAttributeNS(WORD, "left") || indent.getAttributeNS(WORD, "start"))
  return left > 0 ? left : 0
}

function textParagraph(scope: Scope, node: PhpRecord, style: Style): Element {
  const properties = paragraphProperties(scope)
  const alignment = ALIGNMENTS[String(attrsOf(node).textAlign)]
  if (alignment) put(properties, PARAGRAPH_ORDER, word(scope.doc, "jc", { val: alignment }))
  return paragraphOf(scope, properties, inlineRuns(scope, nodes(node.content), style))
}

function listParagraphs(scope: Scope, node: PhpRecord, style: Style, depth = 1): Element[] {
  return nodes(node.content).flatMap((item, index) =>
    nodes(item.content).flatMap((child, position) => {
      if (child.type === "bulletList" || child.type === "orderedList") return listParagraphs(scope, child, style, depth + 1)
      const properties = drop(paragraphProperties(scope), ["numPr"])
      const left = indentOf(scope) + INDENT * depth
      put(properties, PARAGRAPH_ORDER, word(scope.doc, "tabs", {}, [word(scope.doc, "tab", { val: "left", pos: left })]))
      put(properties, PARAGRAPH_ORDER, word(scope.doc, "ind", position === 0 ? { left, hanging: INDENT } : { left }))
      const marker = position === 0 ? [...textRuns(scope, node.type === "bulletList" ? "•" : `${index + 1}.`, style), word(scope.doc, "r", {}, [word(scope.doc, "tab")])] : []
      return [paragraphOf(scope, properties, [...marker, ...inlineRuns(scope, nodes(child.content), style)])]
    }),
  )
}

function columnWidths(rows: PhpRecord[], width: number): number[] {
  const weights: number[] = []
  const below: number[] = []
  for (const row of rows) {
    let column = 0
    for (const cell of nodes(row.content)) {
      while ((below[column] ?? 0) > 0) column++
      const { colspan, rowspan, colwidth } = attrsOf(cell)
      const span = wholeNumber(colspan, 1)
      for (let offset = 0; offset < span; offset++) {
        const declared = Array.isArray(colwidth) ? Number(colwidth[offset]) : 0
        weights[column + offset] ??= 0
        if (declared > 0 && weights[column + offset] === 0) weights[column + offset] = declared
        below[column + offset] = wholeNumber(rowspan, 1)
      }
      column += span
    }
    for (let index = 0; index < weights.length; index++) below[index] = Math.max(0, (below[index] ?? 0) - 1)
  }
  const known = weights.filter((weight) => weight > 0)
  const usual = known.length > 0 ? known.reduce((sum, weight) => sum + weight, 0) / known.length : 100
  const filled = weights.map((weight) => (weight > 0 ? weight : usual))
  const total = filled.reduce((sum, weight) => sum + weight, 0)
  return filled.map((weight) => Math.round((width * weight) / total))
}

function cellElement(scope: Scope, cell: PhpRecord | null, width: number, span: number, merge: "restart" | "continue" | null): Element {
  const { doc } = scope
  const { backgroundColor, textColor, textAlign, bold, italic } = cell === null ? ({} as PhpRecord) : attrsOf(cell)
  const properties = word(doc, "tcPr", {}, [word(doc, "tcW", { w: width, type: "dxa" })])
  if (span > 1) properties.appendChild(word(doc, "gridSpan", { val: span }))
  if (merge !== null) properties.appendChild(word(doc, "vMerge", { val: merge }))
  const fill = hex(backgroundColor)
  if (fill) properties.appendChild(word(doc, "shd", { val: "clear", color: "auto", fill }))
  properties.appendChild(word(doc, "vAlign", { val: "center" }))
  const spacing = word(doc, "pPr", {}, [word(doc, "spacing", { before: 0, after: 0, line: 240, lineRule: "auto" })])
  const alignment = ALIGNMENTS[String(textAlign)]
  if (alignment) put(spacing, PARAGRAPH_ORDER, word(doc, "jc", { val: alignment }))
  const inside: Scope = { doc, run: scope.run, paragraph: spacing, width }
  const style: Style = { ...(typeof bold === "boolean" ? { bold } : {}), ...(typeof italic === "boolean" ? { italic } : {}), ...(hex(textColor) ? { color: hex(textColor) } : {}) }
  const blocks = cell === null || merge === "continue" ? [] : blockElements(inside, nodes(cell.content), style)
  if (!isWord(blocks.at(-1) ?? null, "p")) blocks.push(paragraphOf(inside, paragraphProperties(inside), []))
  return word(doc, "tc", {}, [properties, ...blocks])
}

function tableElement(scope: Scope, node: PhpRecord): Element {
  const { doc } = scope
  const rows = nodes(node.content)
  const indent = indentOf(scope)
  const available = scope.width - indent
  const widths = columnWidths(rows, available)
  const inside: Scope = { ...scope, run: scope.run === null ? null : drop(copiedElement(scope.run, scope.doc), ["b", "bCs", "i", "iCs", "u", "color", "highlight", "shd"]) }
  const merged = new Map<number, { rows: number; span: number; cell: PhpRecord }>()
  const lines = rows.map((row) => {
    const pending = nodes(row.content)
    const cells: Element[] = []
    let column = 0
    while (column < widths.length) {
      const held = merged.get(column)
      const cell = held === undefined ? pending.shift() : held.cell
      if (cell === undefined) break
      const span = held?.span ?? wholeNumber(attrsOf(cell).colspan, 1)
      const height = wholeNumber(attrsOf(cell).rowspan, 1)
      const width = widths.slice(column, column + span).reduce((sum, value) => sum + value, 0)
      cells.push(cellElement(inside, cell, width, span, held !== undefined ? "continue" : height > 1 ? "restart" : null))
      if (held === undefined && height > 1) merged.set(column, { rows: height - 1, span, cell })
      else if (held !== undefined && --held.rows === 0) merged.delete(column)
      column += span
    }
    return word(doc, "tr", {}, [word(doc, "trPr", {}, [word(doc, "cantSplit")]), ...cells])
  })
  const properties = word(doc, "tblPr", {}, [
    ...(indent > 0 ? [word(doc, "tblW", { w: available, type: "dxa" }), word(doc, "tblInd", { w: indent, type: "dxa" })] : [word(doc, "tblW", { w: 5000, type: "pct" })]),
    word(doc, "tblBorders", {}, BORDERS.map((side) => word(doc, side, { val: "single", sz: 4, space: 0, color: "auto" }))),
    word(doc, "tblLayout", { type: "fixed" }),
    word(doc, "tblCellMar", {}, ["left", "right"].map((side) => word(doc, side, { w: 70, type: "dxa" }))),
  ])
  return word(doc, "tbl", {}, [properties, word(doc, "tblGrid", {}, widths.map((width) => word(doc, "gridCol", { w: width }))), ...lines])
}

function blockElements(scope: Scope, content: PhpRecord[], style: Style = {}): Element[] {
  return content.flatMap((node) => {
    if (node.type === "table") return nodes(node.content).length > 0 ? [tableElement(scope, node)] : []
    if (node.type === "bulletList" || node.type === "orderedList") return listParagraphs(scope, node, style)
    return node.type === "paragraph" ? [textParagraph(scope, node, style)] : []
  })
}

function sectionWidth(section: Element | null): number {
  if (section === null) return PAGE_WIDTH
  const [size, margin] = [wordChild(section, "pgSz"), wordChild(section, "pgMar")]
  const read = (element: Element | null, name: string) => Number(element?.getAttributeNS(WORD, name) ?? Number.NaN)
  const width = read(size, "w") - read(margin, "left") - read(margin, "right")
  return width > 0 ? width : PAGE_WIDTH
}

function widthAt(host: Element, page: number): number {
  const cell = closest(host, "tc")
  if (cell !== null) {
    const properties = wordChild(cell, "tcPr")
    const size = properties === null ? null : wordChild(properties, "tcW")
    const width = size !== null && wordValueOf(size, "type") === "dxa" ? Number(wordValueOf(size, "w")) : Number.NaN
    return width > 0 ? width : Math.round(page / 2)
  }
  for (let node: Node | null = host; node !== null; node = node.nextSibling) {
    if (isWord(node, "sectPr")) return sectionWidth(node)
    const properties = isWord(node, "p") ? wordChild(node, "pPr") : null
    const section = properties === null ? null : wordChild(properties, "sectPr")
    if (section !== null) return sectionWidth(section)
  }
  return page
}

function wordValueOf(element: Element, name: string): string {
  return element.getAttributeNS(WORD, name) ?? ""
}

const EMPTY = new Set(["bookmarkStart", "bookmarkEnd", "proofErr"])
const hasContent = (siblings: Node[]): boolean => siblings.some((node) => node.nodeType === 1 && !EMPTY.has((node as Element).localName ?? "") && ((node.textContent ?? "").trim() !== "" || /<w:(br|tab|drawing|pict|sdt|fldChar)[ />]/.test(new XMLSerializer().serializeToString(node))))

function siblingOf(node: Node, step: "nextSibling" | "previousSibling"): Node | null {
  let found = node[step]
  while (found !== null && found.nodeType !== 1) found = found[step]
  return found
}

function separateTables(table: Element, doc: Document): void {
  const after = siblingOf(table, "nextSibling")
  if (after === null || isWord(after, "tbl") || isWord(after, "sectPr")) table.parentNode?.insertBefore(word(doc, "p"), after)
  const before = siblingOf(table, "previousSibling")
  if (isWord(before, "tbl")) table.parentNode?.insertBefore(word(doc, "p"), table)
}

function splitParagraph(host: Element, control: Element, scope: Scope, content: PhpRecord[]): void {
  let top: Node = control
  while (top.parentNode !== host) top = top.parentNode!
  const siblings = childrenOf(host).filter((node) => !isWord(node, "pPr"))
  const place = siblings.indexOf(top)
  const [before, after] = [siblings.slice(0, place), siblings.slice(place + 1)]
  const pieces = blockElements(scope, content)
  if (hasContent(before)) {
    if (!isWord(pieces[0] ?? null, "p")) pieces.unshift(paragraphOf(scope, paragraphProperties(scope), []))
    const [first] = pieces
    const start = wordChild(first!, "pPr")?.nextSibling ?? null
    for (const node of before) first!.insertBefore(node, start)
  }
  if (hasContent(after)) {
    if (!isWord(pieces.at(-1) ?? null, "p")) pieces.push(paragraphOf(scope, paragraphProperties(scope), []))
    for (const node of after) pieces.at(-1)!.appendChild(node)
  }
  const section = scope.paragraph === null ? null : wordChild(scope.paragraph, "sectPr")
  if (section !== null) {
    if (!isWord(pieces.at(-1) ?? null, "p")) pieces.push(paragraphOf(scope, paragraphProperties(scope), []))
    put(wordChild(pieces.at(-1)!, "pPr")!, PARAGRAPH_ORDER, copiedElement(section, scope.doc))
  }
  const parent = host.parentNode!
  for (const piece of pieces) parent.insertBefore(piece, host)
  parent.removeChild(host)
  for (const piece of pieces) if (isWord(piece, "tbl")) separateTables(piece, scope.doc)
}

function inlineControl(control: Element, doc: Document): Element {
  if (closest(control, "p") !== null) return control
  const properties = wordChild(control, "sdtPr")
  const inner = (elementsOf(control, "p")[0] ?? null)
  const paragraph = inner === null ? null : wordChild(inner, "pPr")
  const runs = inner === null ? [] : childrenOf(inner).filter((node) => isWord(node, "r"))
  const field = word(doc, "sdt", {}, [...(properties === null ? [] : [properties]), word(doc, "sdtContent", {}, runs)])
  control.parentNode!.replaceChild(word(doc, "p", {}, [...(paragraph === null ? [] : [paragraph]), field]), control)
  return field
}

const said = (text: string): PhpRecord[] => (text === "" ? [] : [{ type: "paragraph", content: [{ type: "text", text }] }])

function looseCell(values: DocxValues, key: string): PhpRecord[] {
  const place = splitCellKey(key)
  return place === null ? [] : said(values.tables.get(place.question)?.[0]?.celdas[place.cell] ?? "")
}

type PlacedImage = { id: string; width: number; height: number; index: number }

function fillControl(found: Element, doc: Document, values: DocxValues, page: number, placed: ReadonlyMap<string, PlacedImage> = new Map()): void {
  const field = fieldOf(found)
  if (field === null || !attached(found)) return
  const control = inlineControl(found, doc)
  const host = closest(control, "p")!
  const firstRun = shownRun(control)
  const scope: Scope = { doc, run: firstRun === null ? null : wordChild(firstRun, "rPr"), paragraph: wordChild(host, "pPr"), width: widthAt(host, page) }
  const content = field.origen === "formulario" ? (values.answers.get(field.clave) ?? looseCell(values, field.clave)) : []
  const [only] = content
  if (content.length > 1 || (only !== undefined && only.type !== "paragraph")) {
    splitParagraph(host, control, scope, content)
    return
  }
  const image = field.origen === "sistema" ? placed.get(field.clave) : undefined
  const text = values.variables[field.clave] ?? ""
  const runs =
    image !== undefined
      ? [imageRun(doc, image), ...textRuns(scope, `\n${text.trim()}`, {})]
      : only === undefined
        ? field.origen === "sistema"
          ? textRuns(scope, text, {})
          : []
        : inlineRuns(scope, nodes(only.content))
  for (const run of runs) control.parentNode!.insertBefore(run, control)
  control.parentNode!.removeChild(control)
}

type CellField = { control: Element; key: string; question: string; cell: string }

function cellFields(node: Element, table: Element): CellField[] {
  return controlsOf(node).flatMap((control) => {
    const field = closest(control, "tbl") === table ? fieldOf(control) : null
    const place = field?.origen === "formulario" ? splitCellKey(field.clave) : null
    return place === null ? [] : [{ control, key: field!.clave, ...place }]
  })
}

function fillCells(fields: CellField[], textsOf: (question: string) => CellTexts, doc: Document, values: DocxValues, page: number): void {
  for (const { control, key, question, cell } of fields) {
    fillControl(control, doc, { ...values, answers: new Map([[key, said(textsOf(question)[cell] ?? "")]]) }, page)
  }
}

function repeatedIn(fields: CellField[], copyOf: (question: string) => PrintedCopy | undefined): { question: string; repeat: string } | null {
  for (const { question, cell } of fields) {
    const repeat = Object.entries(copyOf(question)?.filas ?? {}).find(([, lines]) => lines[0] !== undefined && Object.hasOwn(lines[0], cell))
    if (repeat !== undefined) return { question, repeat: repeat[0] }
  }
  return null
}

function holdsOnly(cell: Element, control: Element): boolean {
  const properties = wordChild(cell, "tcPr")
  if (properties !== null && wordChild(properties, "vMerge") !== null) return false
  if (controlsOf(cell).length > 1 || elementsOf(cell, "tbl").length > 0) return false
  return elementsOf(cell, "r").every(
    (run) =>
      closest(run, "sdt") === control ||
      childrenOf(run).every((node) => node.nodeType !== 1 || isWord(node, "rPr") || (isWord(node, "t") && (node.textContent ?? "").trim() === "")),
  )
}

function joinCells(fields: CellField[], joined: Record<string, number[]>, position: number, doc: Document): void {
  for (const { control, cell: id } of fields) {
    const own = closest(control, "tc")
    const isJoined = (at: number) => joined[id]?.includes(at) === true
    if (own === null || !(isJoined(position) || isJoined(position + 1)) || !holdsOnly(own, control)) continue
    const properties = wordChild(own, "tcPr") ?? (own.insertBefore(word(doc, "tcPr"), own.firstChild) as Element)
    put(properties, CELL_ORDER, word(doc, "vMerge", { val: isJoined(position) ? "continue" : "restart" }))
  }
}

function fillTable(table: Element, copyOf: (question: string) => PrintedCopy | undefined, doc: Document, values: DocxValues, page: number): void {
  const rows = childrenOf(table).filter((node): node is Element => isWord(node, "tr"))
  for (let index = 0; index < rows.length; ) {
    const repeated = repeatedIn(cellFields(rows[index]!, table), copyOf)
    if (repeated === null) {
      fillCells(cellFields(rows[index]!, table), (question) => copyOf(question)?.celdas ?? {}, doc, values, page)
      index++
      continue
    }
    const { question: owner, repeat } = repeated
    const block: Element[] = []
    for (; index < rows.length; index++) {
      const next = repeatedIn(cellFields(rows[index]!, table), copyOf)
      if (next?.question !== owner || next.repeat !== repeat) break
      block.push(rows[index]!)
    }
    const lines = copyOf(owner)!.filas[repeat]!
    const sample = lines.length > 1 ? block.map((row) => copiedElement(row, doc)) : []
    const after = block.at(-1)!.nextSibling
    lines.forEach((line, position) => {
      const shown = position === 0 ? block : position === lines.length - 1 ? sample : sample.map((row) => copiedElement(row, doc))
      if (position > 0) for (const row of shown) table.insertBefore(row, after)
      const fields = cellFields(shown[0]!, table).filter(({ question }) => question === owner)
      if (block.length === 1) joinCells(fields, copyOf(owner)!.unidas ?? {}, position, doc)
      for (const row of shown) fillCells(cellFields(row, table), (question) => ({ ...copyOf(question)?.celdas, ...(question === owner ? line : {}) }), doc, values, page)
    })
  }
}

function widthOf(cell: Element): { span: number; width: number } {
  const properties = wordChild(cell, "tcPr")
  const size = properties === null ? null : wordChild(properties, "tcW")
  const span = properties === null ? null : wordChild(properties, "gridSpan")
  return { span: wholeNumber(Number(wordValue(span)), 1), width: size !== null && wordValueOf(size, "type") === "dxa" ? Number(wordValueOf(size, "w")) : 0 }
}

function fitGrid(table: Element, doc: Document): void {
  const grid = wordChild(table, "tblGrid")
  if (grid === null) return
  const rows = childrenOf(table).filter((node) => isWord(node, "tr"))
  const cells = rows.flatMap((row) => {
    let column = 0
    return childrenOf(row).filter((node): node is Element => isWord(node, "tc")).map((cell) => {
      const { width, ...declared } = widthOf(cell)
      const span = Math.min(declared.span, 200)
      column += span
      return { column: column - span, span, width }
    })
  })
  const widths = Array.from({ length: Math.max(0, ...cells.map(({ column, span }) => column + span)) }, () => 0)
  for (const { column, span, width } of cells.toSorted((left, right) => left.span - right.span)) {
    const inside = Array.from({ length: span }, (_, offset) => column + offset)
    const unknown = inside.filter((index) => widths[index] === 0)
    const rest = width - inside.reduce((sum, index) => sum + widths[index]!, 0)
    if (rest > 0) for (const index of unknown) widths[index] = Math.round(rest / unknown.length)
  }
  if (widths.length === 0 || widths.some((width) => width <= 0)) return
  table.replaceChild(word(doc, "tblGrid", {}, widths.map((width) => word(doc, "gridCol", { w: width }))), grid)
}

function fillTables(doc: Document, values: DocxValues, page: number): void {
  const tables = elementsOf(doc, "tbl")
  for (const table of tables) {
    const questions = [...new Set(cellFields(table, table).map(({ question }) => question))].filter((question) => values.tables.has(question))
    if (questions.length === 0) continue
    fitGrid(table, doc)
    const copies = Math.max(...questions.map((question) => values.tables.get(question)!.length))
    const sample = copies > 1 ? copiedElement(table, doc) : table
    let last = table
    for (let copy = 0; copy < copies; copy++) {
      const shown = copy === 0 ? table : copy === copies - 1 ? sample : copiedElement(sample, doc)
      if (copy > 0) {
        const next = last.nextSibling
        last.parentNode!.insertBefore(word(doc, "p"), next)
        last.parentNode!.insertBefore(shown, next)
        last = shown
      }
      fillTable(shown, (question) => values.tables.get(question)?.[copy], doc, values, page)
    }
  }
}

async function imageRelation(zip: JSZip, part: string, logo: Buffer, name: string = FACULTY_LOGO, id: string = "rIdLogoFacultad"): Promise<string> {
  const { extension, mime } = imageInfo(logo)
  const media = `media/${name}.${extension}`
  zip.file(`word/${media}`, logo)
  const types = xmlOf((await zip.file(CONTENT_TYPES)?.async("string")) ?? "")
  if (types !== null) {
    const defaults = types.getElementsByTagName("Default")
    const known = Array.from({ length: defaults.length }, (_, index) => defaults.item(index)?.getAttribute("Extension")?.toLowerCase())
    if (!known.includes(extension)) {
      const entry = types.createElementNS(types.documentElement!.namespaceURI, "Default")
      entry.setAttribute("Extension", extension)
      entry.setAttribute("ContentType", mime)
      types.documentElement!.insertBefore(entry, types.documentElement!.firstChild)
      zip.file(CONTENT_TYPES, new XMLSerializer().serializeToString(types))
    }
  }
  const relationsPart = part.replace(/^word\/(.*)$/, "word/_rels/$1.rels")
  const empty = `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="${PACKAGE_RELATIONS}"/>`
  const relations = xmlOf((await zip.file(relationsPart)?.async("string")) ?? empty)!
  const relation = relations.createElementNS(PACKAGE_RELATIONS, "Relationship")
  for (const [key, value] of Object.entries({ Id: id, Type: IMAGE_RELATION, Target: media })) relation.setAttribute(key, value)
  relations.documentElement!.appendChild(relation)
  zip.file(relationsPart, new XMLSerializer().serializeToString(relations))
  return id
}

const SIGNATURE_IMAGE_EMU = 685800
const PICTURE = "http://schemas.openxmlformats.org/drawingml/2006/picture"

function imageRun(doc: Document, image: PlacedImage): Element {
  const xml = `<w:r xmlns:w="${WORD}"><w:drawing><wp:inline xmlns:wp="${DRAWING_FRAME}" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${image.width}" cy="${image.height}"/><wp:docPr id="${9000 + image.index}" name="Firma ${image.index}" descr="firma_electronica"/><a:graphic xmlns:a="${DRAWING}"><a:graphicData uri="${PICTURE}"><pic:pic xmlns:pic="${PICTURE}"><pic:nvPicPr><pic:cNvPr id="0" name="firma_${image.index}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip xmlns:r="${RELATION}" r:embed="${image.id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${image.width}" cy="${image.height}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`
  return doc.importNode(xmlOf(xml)!.documentElement!, true) as Element
}

async function placeImages(zip: JSZip, part: string, doc: Document, images: Record<string, Buffer> | undefined, start: number): Promise<Map<string, PlacedImage>> {
  const placed = new Map<string, PlacedImage>()
  if (images === undefined) return placed
  for (const control of controlsOf(doc)) {
    const field = fieldOf(control)
    const image = field?.origen === "sistema" ? images[field.clave] : undefined
    if (field === null || image === undefined || placed.has(field.clave)) continue
    const index = start + placed.size
    const id = await imageRelation(zip, part, image, `firma_${index}`, `rIdFirma${index}`)
    const [width, height] = fitted(SIGNATURE_IMAGE_EMU, SIGNATURE_IMAGE_EMU, image)
    placed.set(field.clave, { id, width, height, index })
  }
  return placed
}

function fitted(width: number, height: number, logo: Buffer): [number, number] {
  const image = imageInfo(logo)
  const scale = Math.min(width / image.width, height / image.height)
  return [Math.round(image.width * scale), Math.round(image.height * scale)]
}

async function placeLogo(zip: JSZip, part: string, doc: Document, logo: Buffer | null): Promise<boolean> {
  const frames = elementsOf(doc, "docPr", DRAWING_FRAME)
    .filter((mark) => mark.getAttribute("descr") === FACULTY_LOGO)
    .map((mark) => mark.parentNode as Element)
  if (frames.length === 0 || logo === null) return false
  const id = await imageRelation(zip, part, logo)
  for (const frame of frames) {
    const extent = (elementsOf(frame, "extent", DRAWING_FRAME)[0] ?? null)
    const [width, height] = extent === null ? [0, 0] : fitted(Number(extent.getAttribute("cx")), Number(extent.getAttribute("cy")), logo)
    for (const size of [extent, (elementsOf(frame, "ext", DRAWING)[0] ?? null)]) {
      if (width > 0 && size !== null) {
        size.setAttribute("cx", String(width))
        size.setAttribute("cy", String(height))
      }
    }
    (elementsOf(frame, "blip", DRAWING)[0] ?? null)?.setAttributeNS(RELATION, "r:embed", id)
  }
  return true
}

function blankLine(node: Node | null): node is Element {
  if (!isWord(node, "p") || hasContent(childrenOf(node).filter((child) => !isWord(child, "pPr")))) return false
  const properties = wordChild(node, "pPr")
  return properties === null || wordChild(properties, "sectPr") === null
}

function dropHiddenTables(doc: Document, hidden: ReadonlySet<string>): boolean {
  const tables = elementsOf(doc, "tbl")
  let dropped = false
  for (const table of tables) {
    const titled = tableQuestion(table)
    const questions = [...(titled === null ? [] : [titled]), ...cellFields(table, table).map(({ question }) => question)]
    if (!attached(table) || questions.length === 0 || questions.some((question) => !hidden.has(question))) continue
    const parent = table.parentNode!
    const next = siblingOf(table, "nextSibling")
    const follows = next === null ? null : siblingOf(next, "nextSibling")
    if (blankLine(next) && follows !== null && !isWord(follows, "sectPr")) parent.removeChild(next)
    parent.removeChild(table)
    if (isWord(parent, "tc") && !childrenOf(parent).some((node) => isWord(node, "p"))) parent.appendChild(word(doc, "p"))
    dropped = true
  }
  return dropped
}

function dropBlankSheet(doc: Document): boolean {
  const body = (elementsOf(doc, "body")[0] ?? null)
  const blocks = body === null ? [] : childrenOf(body).filter((node) => node.nodeType === 1)
  const last = blocks.pop() ?? null
  if (!isWord(last, "sectPr")) return false
  const blank: Node[] = []
  for (let block = blocks.pop() ?? null; isWord(block, "p"); block = blocks.pop() ?? null) {
    const properties = wordChild(block, "pPr")
    const section = properties === null ? null : wordChild(properties, "sectPr")
    if (section !== null) {
      for (const node of blank) body!.removeChild(node)
      body!.replaceChild(section, last)
      return true
    }
    if (hasContent([block])) return false
    blank.push(block)
  }
  return false
}

async function keepShortLines(zip: JSZip): Promise<void> {
  const doc = xmlOf((await zip.file(SETTINGS)?.async("string")) ?? "")
  const compat = doc?.documentElement ? wordChild(doc.documentElement, "compat") : null
  if (!doc || compat === null || wordChild(compat, "doNotExpandShiftReturn") !== null) return
  compat.insertBefore(word(doc, "doNotExpandShiftReturn"), compat.firstChild)
  zip.file(SETTINGS, new XMLSerializer().serializeToString(doc))
}

export async function fillDocx(bytes: Uint8Array, values: DocxValues): Promise<Buffer> {
  const zip = await JSZip.loadAsync(bytes)
  let page = PAGE_WIDTH
  let signatureIndex = 1
  for (const part of [BODY, ...marginParts(zip)]) {
    const doc = xmlOf((await zip.file(part)?.async("string")) ?? "")
    if (doc === null) throw new Error("El documento de la plantilla no puede abrirse.")
    if (part === BODY) {
      page = sectionWidth(elementsOf(doc, "sectPr").at(-1) ?? null)
    }
    const dropped = values.hidden !== undefined && values.hidden.size > 0 && dropHiddenTables(doc, values.hidden)
    const filled = controlsOf(doc).length > 0
    if (filled) fillTables(doc, values, page)
    const placed = await placeImages(zip, part, doc, values.images, signatureIndex)
    signatureIndex += placed.size
    for (const control of controlsOf(doc)) fillControl(control, doc, values, page, placed)
    const logo = await placeLogo(zip, part, doc, values.logo)
    const trimmed = part === BODY && dropBlankSheet(doc)
    const margins = part === BODY && keepOwnMargins(doc)
    if (dropped || filled || logo || trimmed || margins || placed.size > 0) zip.file(part, new XMLSerializer().serializeToString(doc))
  }
  await keepShortLines(zip)
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" })
}
