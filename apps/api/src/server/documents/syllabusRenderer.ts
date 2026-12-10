import { createHash } from "node:crypto"
import { DOMParser } from "@xmldom/xmldom"
import JSZip from "jszip"
import { docxFields } from "../configuration/templateDocx"
import { isRecord, list, type PhpRecord } from "../configuration/phpValues"
import { fillDocx } from "./docx/filledDocx"
import { buildSyllabusWord, variablesOf, type DocumentRenderInput, type LogoSource } from "./docx/syllabusWordDocument"
import { packageWord } from "./docx/wordPackage"
import { plainTextPdf, syllabusLines } from "./plainTextPdf"

export type { DocumentRenderInput, LogoSource } from "./docx/syllabusWordDocument"

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
const REQUIRED_ENTRIES = ["[Content_Types].xml", "_rels/.rels", "word/document.xml"]

export type RenderedDocument = { format: string; mime: string; extension: string; bytes: Buffer; reproducible: boolean }
export type DocumentBundle = { docx: RenderedDocument; pdf: RenderedDocument }
export type WordTemplate = { id: string; sha256: string }
export type WordTemplateSource = (template: WordTemplate) => Promise<Buffer>
export type PdfConverter = (docx: Buffer, generatedAt: string) => Promise<Buffer>

export function fingerprint(document: RenderedDocument): string {
  return createHash("sha256").update(document.bytes).digest("hex")
}

function timestamp(value: string): number {
  const time = Date.parse(value)
  return Number.isNaN(time) ? 0 : Math.floor(time / 1000)
}

export async function renderDocx(input: DocumentRenderInput, logos: LogoSource): Promise<Buffer> {
  const word = await buildSyllabusWord(input, logos)
  return packageWord(word, { creator: "Sílabos UEB", title: input.subject, description: `Revisión ${input.revisionNumber}`, created: timestamp(input.generatedAt) })
}

function wordTemplateOf(snapshot: PhpRecord): WordTemplate | null {
  const template = snapshot.word_document
  return isRecord(template) && typeof template.id === "string" && typeof template.sha256 === "string" ? { id: template.id, sha256: template.sha256 } : null
}

const blank = (node: PhpRecord): boolean => node.type === "paragraph" && list(node.content ?? []).length === 0

function written(document: unknown): PhpRecord[] {
  const content = isRecord(document) ? list(document.content ?? []).filter(isRecord) : []
  const filled = content.map((node) => !blank(node))
  return content.slice(Math.max(0, filled.indexOf(true)), filled.lastIndexOf(true) + 1)
}

function answersOf(snapshot: PhpRecord): Map<string, PhpRecord[]> {
  const fields = list(snapshot.sections ?? []).flatMap((section) => (isRecord(section) ? list(section.fields ?? []) : []))
  return new Map(fields.filter(isRecord).map((field) => [String(field.key), written(field.value)]))
}

async function facultyLogo(snapshot: PhpRecord, logos: LogoSource): Promise<Buffer | null> {
  const embedded = isRecord(snapshot.logos) ? snapshot.logos.faculty : null
  if (typeof embedded === "string" && embedded !== "") return Buffer.from(embedded, "base64")
  const career = isRecord(snapshot.academic_context) && isRecord(snapshot.academic_context.career) ? snapshot.academic_context.career : {}
  return (await logos("faculty", typeof career.faculty_id === "string" ? career.faculty_id : null))?.bytes ?? null
}

export async function filledTemplate({ snapshot }: DocumentRenderInput, logos: LogoSource, templates: WordTemplateSource): Promise<Buffer | null> {
  const template = wordTemplateOf(snapshot)
  if (template === null) return null
  const bytes = await templates(template)
  if (createHash("sha256").update(bytes).digest("hex") !== template.sha256) throw new Error("El documento de la plantilla no es el que se envió.")
  if ((await docxFields(bytes)).length === 0) return null
  return fillDocx(bytes, { answers: answersOf(snapshot), variables: variablesOf(snapshot), logo: await facultyLogo(snapshot, logos) })
}

export async function renderSyllabusDocuments(input: DocumentRenderInput, logos: LogoSource, convert: PdfConverter | null, templates: WordTemplateSource | null = null): Promise<DocumentBundle> {
  const docx = (templates === null ? null : await filledTemplate(input, logos, templates)) ?? (await renderDocx(input, logos))
  const pdf = convert === null ? plainTextPdf(syllabusLines(input)) : await convert(docx, input.generatedAt)
  return {
    docx: { format: "docx", mime: DOCX_MIME, extension: "docx", bytes: docx, reproducible: true },
    pdf: { format: "pdf", mime: "application/pdf", extension: "pdf", bytes: pdf, reproducible: convert === null },
  }
}

function wellFormed(xml: string): boolean {
  let valid = true
  const parser = new DOMParser({
    onError: (level) => {
      if (level !== "warning") valid = false
    },
  })
  try {
    parser.parseFromString(xml, "text/xml")
  } catch {
    return false
  }
  return valid
}

export async function validateBundle(bundle: DocumentBundle): Promise<void> {
  const { docx, pdf } = bundle
  if (docx.format !== "docx" || docx.mime !== DOCX_MIME || !docx.bytes.subarray(0, 2).equals(Buffer.from("PK"))) {
    throw new Error("El renderer no produjo un DOCX válido.")
  }
  if (pdf.format !== "pdf" || pdf.mime !== "application/pdf" || !pdf.bytes.subarray(0, 5).equals(Buffer.from("%PDF-")) || !pdf.bytes.subarray(-6).equals(Buffer.from("%%EOF\n"))) {
    throw new Error("El renderer no produjo un PDF válido.")
  }
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(docx.bytes)
  } catch {
    throw new Error("El paquete DOCX no puede abrirse.")
  }
  if (REQUIRED_ENTRIES.some((entry) => zip.file(entry) === null)) throw new Error("El paquete DOCX está incompleto.")
  const documentXml = await zip.file("word/document.xml")?.async("string")
  if (documentXml === undefined || !wellFormed(documentXml)) throw new Error("El contenido principal del DOCX no es XML válido.")
}
