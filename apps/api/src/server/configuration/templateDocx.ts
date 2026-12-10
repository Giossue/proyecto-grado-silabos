import { DOMParser, type Document, type Element } from "@xmldom/xmldom"
import JSZip from "jszip"
import { HttpFailure } from "../http/failures"
import { validationError } from "../http/responses"
import { isRecord } from "./phpValues"

export type DocxField = { clave: string; origen: string; alias: string }

export const NOT_A_DOCX = "El documento debe ser un archivo de Word (.docx)."

const WORD = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
const BODY = "word/document.xml"
const MARGIN = /^word\/(header|footer)(\d*)\.xml$/

const notADocx = (): HttpFailure => new HttpFailure(validationError({ documento: [NOT_A_DOCX] }))

function xmlOf(text: string): Document | null {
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

function wordChild(element: Element, name: string): Element | null {
  for (let node = element.firstChild; node !== null; node = node.nextSibling) {
    const child = node as Element
    if (child.nodeType === 1 && child.namespaceURI === WORD && child.localName === name) return child
  }
  return null
}

function wordValue(element: Element | null): string {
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

function fieldOf(control: Element): DocxField | null {
  const properties = wordChild(control, "sdtPr")
  if (properties === null) return null
  const key = tagKey(wordValue(wordChild(properties, "tag")))
  if (key === null) return null
  const separator = key.indexOf(":")
  const alias = wordValue(wordChild(properties, "alias")).trim()
  return { clave: separator < 0 ? key : key.slice(separator + 1), origen: separator < 0 ? "" : key.slice(0, separator), alias: alias === "" ? key : alias }
}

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
  const controls = xml.getElementsByTagNameNS(WORD, "sdt")
  return Array.from({ length: controls.length }, (_, index) => controls.item(index))
    .filter((control): control is Element => control !== null)
    .map(fieldOf)
    .filter((field): field is DocxField => field !== null)
}

export async function docxFields(bytes: Uint8Array): Promise<DocxField[]> {
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(bytes)
  } catch {
    throw notADocx()
  }
  if (zip.file(BODY) === null) throw notADocx()
  const margins = Object.values(zip.files)
    .filter((entry) => !entry.dir && MARGIN.test(entry.name))
    .map((entry) => entry.name)
    .sort(marginOrder)
  const fields = new Map<string, DocxField>()
  for (const part of [BODY, ...margins]) {
    for (const field of await partFields(zip, part)) {
      const key = `${field.origen}:${field.clave}`
      if (!fields.has(key)) fields.set(key, field)
    }
  }
  return [...fields.values()]
}
