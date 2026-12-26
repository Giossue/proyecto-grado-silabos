import { isSheetMark, MARK_TEXT } from "@silabos/shared/lib/sheetMarks"
import { isNotice, KIND_GLYPHS, type SheetNotice, type TableNotes } from "@silabos/shared/lib/sheetNotices"
import type { SheetKind } from "@silabos/shared/lib/sheetTable"
import { splitCellKey } from "@silabos/shared/lib/sheetTable"
import { DOMParser, XMLSerializer, type Document, type Element, type Node } from "@xmldom/xmldom"
import JSZip from "jszip"
import { HttpFailure } from "../http/failures"
import { validationError } from "../http/responses"
import { isRecord } from "./phpValues"

export type DocxField = { clave: string; origen: string; alias: string }

export const NOT_A_DOCX = "El documento debe ser un archivo de Word (.docx)."

export const WORD = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
export const BODY = "word/document.xml"
const OTHER_SPANISH = /(<w:lang\b[^<>]*?\bw:val=")es(?:-(?!ES")[\w-]*)?"/g
const NOTICE_SIZE = "18"
const ICON_ROOM = "\u00a0".repeat(4)
const MARGIN = /^word\/(header|footer)(\d*)\.xml$/

const notADocx = (): HttpFailure => new HttpFailure(validationError({ documento: [NOT_A_DOCX] }))

export function xmlOf(text: string): Document | null {
  try {
    const parsed = new DOMParser({
      onError: (level, message) => {
        if (level !== "warning") throw new Error(message)
      },
    }).parseFromString(text, "text/xml")
    return parsed.documentElement ? parsed : null
  } catch {
    return null
  }
}

function marginOrder(left: string, right: string): number {
  const [, leftKind = "", leftNumber = ""] = MARGIN.exec(left) ?? []
  const [, rightKind = "", rightNumber = ""] = MARGIN.exec(right) ?? []
  if (leftKind !== rightKind) return leftKind === "header" ? -1 : 1
  return Number(leftNumber || 0) - Number(rightNumber || 0)
}

export function wordChild(element: Element, name: string): Element | null {
  for (let node = element.firstChild; node !== null; node = node.nextSibling) {
    const child = node as Element
    if (child.nodeType === 1 && child.namespaceURI === WORD && child.localName === name) return child
  }
  return null
}

export function wordValue(element: Element | null): string {
  return element?.getAttributeNS(WORD, "val") ?? ""
}

function tagKey(tag: string): string | null {
  let decoded: unknown
  try {
    decoded = JSON.parse(tag)
  } catch {
    return null
  }
  if (!isRecord(decoded) || typeof decoded.clave !== "string") return null
  const key = decoded.clave.trim()
  return key === "" ? null : key
}

export function fieldOf(control: Element): DocxField | null {
  const properties = wordChild(control, "sdtPr")
  if (properties === null) return null
  const key = tagKey(wordValue(wordChild(properties, "tag")))
  if (key === null) return null
  const alias = wordValue(wordChild(properties, "alias")).trim()
  return { ...keyParts(key), alias: alias === "" ? key : alias }
}

function keyParts(key: string): Pick<DocxField, "clave" | "origen"> {
  const separator = key.indexOf(":")
  return { clave: separator < 0 ? key : key.slice(separator + 1), origen: separator < 0 ? "" : key.slice(0, separator) }
}

export function tableQuestion(table: Element): string | null {
  const properties = wordChild(table, "tblPr")
  const key = properties === null ? null : tagKey(wordValue(wordChild(properties, "tblCaption")))
  const field = key === null ? null : keyParts(key)
  return field?.origen === "formulario" ? field.clave : null
}

export function marginParts(zip: JSZip): string[] {
  return Object.values(zip.files)
    .filter((entry) => !entry.dir && MARGIN.test(entry.name))
    .map((entry) => entry.name)
    .sort(marginOrder)
}

export function elementsOf(root: Document | Element, name: string, namespace: string = WORD): Element[] {
  const found: Element[] = []
  let node: Node | null = root.firstChild
  while (node !== null) {
    if (node.nodeType === 1 && (node as Element).localName === name && (node as Element).namespaceURI === namespace) found.push(node as Element)
    let next: Node | null = node.firstChild
    for (let from: Node | null = node; next === null && from !== null && from !== root; from = from.parentNode) next = from.nextSibling
    node = next
  }
  return found
}

export const controlsOf = (node: Document | Element): Element[] => elementsOf(node, "sdt")

async function partFields(zip: JSZip, part: string): Promise<DocxField[]> {
  const entry = zip.file(part)
  if (entry === null) throw notADocx()
  let text: string
  try {
    text = await entry.async("string")
  } catch {
    throw notADocx()
  }
  const xml = xmlOf(text)
  if (xml === null) throw notADocx()
  return controlsOf(xml)
    .map(fieldOf)
    .filter((field): field is DocxField => field !== null)
}

const LINKED_CONTENT = /\/(?:image|oleObject|frame|subDocument)$/

export const LINKED_FILES = "El documento usa imágenes u objetos vinculados desde otra ubicación. Insértelos en el documento y vuelva a guardarlo."

export async function assertNoLinkedContent(bytes: Uint8Array): Promise<void> {
  const zip = await JSZip.loadAsync(bytes).catch(() => null)
  if (zip === null) throw notADocx()
  for (const entry of Object.values(zip.files)) {
    if (entry.dir || !entry.name.endsWith(".rels")) continue
    const xml = xmlOf(await entry.async("string"))
    if (xml === null) throw notADocx()
    const linked = elementsOf(xml, "Relationship", "http://schemas.openxmlformats.org/package/2006/relationships").some(
      (relation) => relation.getAttribute("TargetMode") === "External" && LINKED_CONTENT.test(relation.getAttribute("Type") ?? ""),
    )
    if (linked) throw new HttpFailure(validationError({ documento: [LINKED_FILES] }))
  }
}

export async function docxFields(bytes: Uint8Array): Promise<DocxField[]> {
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(bytes)
  } catch {
    throw notADocx()
  }
  if (zip.file(BODY) === null) throw notADocx()
  const fields = new Map<string, DocxField>()
  for (const part of [BODY, ...marginParts(zip)]) {
    for (const field of await partFields(zip, part)) {
      const key = `${field.origen}:${field.clave}`
      if (!fields.has(key)) fields.set(key, field)
    }
  }
  return [...fields.values()]
}

export function shownRun(control: Element): Element | null {
  const found = control.getElementsByTagNameNS(WORD, "r")
  const runs = Array.from({ length: found.length }, (_, index) => found.item(index)!)
  return runs.find((run) => run.textContent !== "") ?? runs[0] ?? null
}

type FieldText = (field: DocxField, now: string) => string

type FieldName = (field: DocxField) => string | null

function aliasWritten(control: Element, document: Document, nameOf: FieldName): boolean {
  const field = fieldOf(control)
  const wanted = field === null ? null : nameOf(field)
  if (field === null || wanted === null || wanted === field.alias) return false
  const properties = wordChild(control, "sdtPr")!
  const alias = wordChild(properties, "alias") ?? (properties.insertBefore(document.createElementNS(WORD, "w:alias"), properties.firstChild) as Element)
  alias.setAttributeNS(WORD, "w:val", wanted)
  return true
}

function fieldWritten(control: Element, document: Document, textOf: FieldText): boolean {
  const field = fieldOf(control)
  if (field === null || field.origen === "") return false
  const now = control.textContent ?? ""
  const wanted = textOf(field, now)
  if (now === wanted) return false
  const run = shownRun(control)
  if (run === null) return false
  const look = wordChild(run, "rPr")
  while (run.firstChild !== null) run.removeChild(run.firstChild)
  if (look !== null) run.appendChild(look)
  run.appendChild(document.createElementNS(WORD, "w:t")).appendChild(document.createTextNode(wanted))
  const found = control.getElementsByTagNameNS(WORD, "r")
  for (const other of Array.from({ length: found.length }, (_, index) => found.item(index)!)) if (other !== run) other.parentNode?.removeChild(other)
  return true
}

export async function rewritten(bytes: Buffer, rewrite: (xml: Document) => boolean): Promise<Buffer> {
  const zip = await JSZip.loadAsync(bytes).catch(() => null)
  if (zip === null || zip.file(BODY) === null) return bytes
  let changed = false
  for (const part of [BODY, ...marginParts(zip)]) {
    const xml = xmlOf(await zip.file(part)!.async("string"))
    if (xml === null || !rewrite(xml)) continue
    zip.file(part, new XMLSerializer().serializeToString(xml))
    changed = true
  }
  return changed ? zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }) : bytes
}

const withFieldText = (bytes: Buffer, textOf: FieldText, nameOf: FieldName = () => null): Promise<Buffer> =>
  rewritten(bytes, (xml) => controlsOf(xml).filter((control) => [aliasWritten(control, xml, nameOf), fieldWritten(control, xml, textOf)].includes(true)).length > 0)

const GLYPH_PREFIX = new RegExp(`^[${Object.values(KIND_GLYPHS).join("")}] `)

const withoutGlyph = (text: string): string => text.trimStart().replace(GLYPH_PREFIX, "")

const cleaned = (field: DocxField, text: string): string => (field.origen === "formulario" ? withoutGlyph(text) : text.trimStart())

export const withFieldsShown = (bytes: Buffer, names: ReadonlyMap<string, string> = new Map(), kinds: ReadonlyMap<string, SheetKind> = new Map()): Promise<Buffer> => {
  const nameOf = (field: DocxField): string | null => (field.origen === "sistema" && !isSheetMark(field.origen, field.clave) ? (names.get(field.clave) ?? null) : null)
  const glyphOf = (field: DocxField): string => {
    const glyph = field.origen === "formulario" ? KIND_GLYPHS[kinds.get(field.clave) ?? "numero"] : undefined
    return glyph === undefined ? "" : `${glyph} `
  }
  const shown = (field: DocxField, now: string): string => (isNotice(field.clave) ? now.trimStart() : glyphOf(field) + (nameOf(field) ?? cleaned(field, now)))
  return withFieldText(bytes, (field, now) => (isSheetMark(field.origen, field.clave) ? MARK_TEXT : ICON_ROOM + shown(field, now)), nameOf)
}

export const withoutIconRoom = (bytes: Buffer): Promise<Buffer> => withFieldText(bytes, (field, now) => (isNotice(field.clave) ? now.trimStart() : cleaned(field, now)))

function fieldEmptied(control: Element, document: Document): boolean {
  const field = fieldOf(control)
  if (field === null || field.origen === "") return false
  let changed = false
  for (const name of ["drawing", "pict"]) {
    for (const picture of elementsOf(control, name)) {
      picture.parentNode?.removeChild(picture)
      changed = true
    }
  }
  const texts = elementsOf(control, "t")
  for (const text of texts) {
    if ((text.textContent ?? "") === "") continue
    text.removeChild(text.firstChild!)
    text.appendChild(document.createTextNode(""))
    changed = true
  }
  return changed
}

export function keepOwnMargins(document: Document): boolean {
  const current = new Map<string, string>()
  const fitting = new Map<string, Element>()
  let changed = false
  for (const section of elementsOf(document, "sectPr")) {
    const width = elementsOf(section, "pgSz")[0]?.getAttributeNS(WORD, "w") ?? ""
    const own = new Set<string>()
    for (const reference of ["headerReference", "footerReference"].flatMap((name) => elementsOf(section, name))) {
      const kind = `${reference.localName}:${reference.getAttributeNS(WORD, "type")}`
      own.add(kind)
      current.set(kind, width)
      fitting.set(`${kind}:${width}`, reference)
    }
    for (const [kind, inheritedWidth] of current) {
      const reference = fitting.get(`${kind}:${width}`)
      if (own.has(kind) || inheritedWidth === width || reference === undefined) continue
      section.insertBefore(reference.cloneNode(true), section.firstChild)
      current.set(kind, width)
      changed = true
    }
  }
  return changed
}

export const withoutFields = (bytes: Buffer): Promise<Buffer> =>
  rewritten(bytes, (xml) => {
    const emptied = controlsOf(xml).filter((control) => fieldEmptied(control, xml)).length > 0
    return keepOwnMargins(xml) || emptied
  })

function questionIn(table: Element): string | null {
  const cells = controlsOf(table).map(fieldOf).flatMap((field) => (field?.origen === "formulario" ? (splitCellKey(field.clave)?.question ?? []) : []))
  return tableQuestion(table) ?? cells[0] ?? null
}

function noticeLine(xml: Document, { clave, texto }: SheetNotice, look: Element | null, keepNext = true): Element {
  const add = (parent: Element, name: string, values: Record<string, string> = {}): Element => {
    const child = parent.appendChild(xml.createElementNS(WORD, `w:${name}`)) as Element
    for (const [key, value] of Object.entries(values)) child.setAttributeNS(WORD, `w:${key}`, value)
    return child
  }
  const line = xml.createElementNS(WORD, "w:p") as Element
  const layout = add(line, "pPr")
  if (keepNext) add(layout, "keepNext")
  add(layout, "spacing", { before: "0", after: "0" })
  const control = add(line, "sdt")
  const properties = add(control, "sdtPr")
  add(properties, "alias", { val: texto })
  add(properties, "tag", { val: JSON.stringify({ clave }) })
  add(properties, "lock", { val: "contentLocked" })
  const run = add(add(control, "sdtContent"), "r")
  const letter = add(run, "rPr")
  if (look !== null) letter.appendChild(look.cloneNode(true))
  add(letter, "sz", { val: NOTICE_SIZE })
  add(run, "t").appendChild(xml.createTextNode(texto))
  return line
}

export const withNotices = (bytes: Buffer, notices: ReadonlyMap<string, TableNotes>): Promise<Buffer> =>
  rewritten(bytes, (xml) => {
    const noted = elementsOf(xml, "tbl").flatMap((table) => {
      const notes = notices.get(questionIn(table) ?? "")
      return notes === undefined ? [] : [[table, notes] as const]
    })
    for (const [table, { before, after }] of noted) {
      const look = elementsOf(table, "rFonts")[0] ?? null
      for (const notice of before) table.parentNode!.insertBefore(noticeLine(xml, notice, look), table)
      const next = table.nextSibling
      for (const notice of after) table.parentNode!.insertBefore(noticeLine(xml, notice, look, false), next)
    }
    return noted.length > 0
  })

function saysNothing(line: Element): boolean {
  return (line.textContent ?? "").trim() === "" && ["drawing", "pict", "object", "br", "sectPr", "sdt"].every((name) => elementsOf(line, name).length === 0)
}

export const withoutNotices = (bytes: Buffer): Promise<Buffer> =>
  rewritten(bytes, (xml) => {
    const found = controlsOf(xml).filter((control) => isNotice(fieldOf(control)?.clave ?? ""))
    for (const control of found) {
      const line = control.parentNode as Element
      line.removeChild(control)
      if (line.localName === "p" && saysNothing(line)) line.parentNode?.removeChild(line)
    }
    return found.length > 0
  })

export async function inSpanishOfSpain(bytes: Buffer): Promise<Buffer> {
  const zip = await JSZip.loadAsync(bytes).catch(() => null)
  if (zip === null) return bytes
  let changed = false
  for (const entry of zip.file(/^word\/.*\.xml$/)) {
    const text = await entry.async("string")
    const spanish = text.replace(OTHER_SPANISH, '$1es-ES"')
    if (spanish === text) continue
    zip.file(entry.name, spanish)
    changed = true
  }
  return changed ? zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }) : bytes
}
