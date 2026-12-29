import { MARK_TEXT, marksOfAnswer } from "@silabos/shared/lib/sheetMarks"
import { printedTable, type PrintedCopy } from "@silabos/shared/lib/sheetTable"
import { formQuestions, templateFormSchema, type FormQuestion } from "@silabos/shared/schemas/templateForm"
import { createHash } from "node:crypto"
import { DOMParser } from "@xmldom/xmldom"
import JSZip from "jszip"
import { storedForm } from "../configuration/formTemplate"
import { isRecord, list, type PhpRecord } from "../configuration/phpValues"
import { tableGrids, withTableAligns, type TableGrids } from "../configuration/tableAlignmentDocx"
import { createTurns } from "./conversionTurns"
import { fillDocx } from "./docx/filledDocx"
import { previewOwnerOf } from "./pdfCache"

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
const REQUIRED_ENTRIES = ["[Content_Types].xml", "_rels/.rels", "word/document.xml"]
const WITHOUT_WORD_DOCUMENT = "La revisión se envió con el formato anterior, sin el documento de la plantilla, y su PDF ya no se puede generar."
export const WITHOUT_CONVERTER = "Falta configurar el servicio que convierte el documento a PDF."

export type DocumentRenderInput = {
  subject: string
  subjectCode: string
  academicPeriod: string
  revisionNumber: number
  revisionFingerprint: string
  generatedAt: string
  locale: string
  snapshot: PhpRecord
  images?: Record<string, Buffer>
}

export type LogoSource = (source: "institution" | "faculty", facultyId: string | null) => Promise<{ bytes: Buffer; key: string } | null>
export type RenderedDocument = { format: string; mime: string; extension: string; bytes: Buffer }
export type DocumentBundle = { docx: RenderedDocument; pdf: RenderedDocument }
export type WordTemplate = { id: string; sha256: string }
export type WordTemplateFile = { bytes: Buffer; sha256: string }
export type WordTemplateSource = (template: WordTemplate) => Promise<WordTemplateFile>
export type PdfConverter = (docx: Buffer, generatedAt: string, title: string) => Promise<Buffer>

export function fingerprint(document: RenderedDocument): string {
  return createHash("sha256").update(document.bytes).digest("hex")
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

function shownQuestions(snapshot: PhpRecord): Array<{ question: FormQuestion; answer: unknown }> {
  const form = templateFormSchema.safeParse(snapshot.form)
  const answers = isRecord(snapshot.answers) ? snapshot.answers : {}
  const shown = answersOf(snapshot)
  return (form.success ? formQuestions(form.data) : []).flatMap(({ question }) => (shown.has(question.clave) ? [{ question, answer: answers[question.clave] }] : []))
}

function tablesOf(snapshot: PhpRecord): Map<string, PrintedCopy[]> {
  return new Map(shownQuestions(snapshot).flatMap(({ question, answer }) => (question.tipo === "tabla" ? [[question.clave, printedTable(question.ajustes.cuadricula, answer)] as const] : [])))
}

function marksOf(snapshot: PhpRecord): Array<[string, PhpRecord[]]> {
  const mark: PhpRecord[] = [{ type: "paragraph", content: [{ type: "text", text: MARK_TEXT }] }]
  return shownQuestions(snapshot).flatMap(({ question, answer }) => marksOfAnswer(question, answer).map((clave): [string, PhpRecord[]] => [clave, mark]))
}

function hiddenIn(snapshot: PhpRecord): Set<string> {
  const form = templateFormSchema.safeParse(snapshot.form)
  const shown = answersOf(snapshot)
  return new Set((form.success ? formQuestions(form.data) : []).map(({ question }) => question.clave).filter((clave) => !shown.has(clave)))
}

function variablesOf(snapshot: PhpRecord): Record<string, string> {
  const variables = isRecord(snapshot.template_variables) ? snapshot.template_variables : {}
  return Object.fromEntries(Object.entries(variables).map(([key, value]) => [key, typeof value === "string" ? value : String(value ?? "")]))
}

async function facultyLogo(snapshot: PhpRecord, logos: LogoSource): Promise<Buffer | null> {
  const embedded = isRecord(snapshot.logos) ? snapshot.logos.faculty : null
  if (typeof embedded === "string" && embedded !== "") return Buffer.from(embedded, "base64")
  const career = isRecord(snapshot.academic_context) && isRecord(snapshot.academic_context.career) ? snapshot.academic_context.career : {}
  return (await logos("faculty", typeof career.faculty_id === "string" ? career.faculty_id : null))?.bytes ?? null
}

const KEPT_TEMPLATES = 4
const alignedTemplates = new Map<string, Promise<Buffer>>()

function alignedTemplate(bytes: Buffer, grids: TableGrids): Promise<Buffer> {
  const key = createHash("sha256").update(bytes).update(JSON.stringify(grids)).digest("hex")
  const kept = alignedTemplates.get(key)
  const aligned = kept ?? withTableAligns(bytes, grids)
  alignedTemplates.delete(key)
  alignedTemplates.set(key, aligned)
  if (kept === undefined) aligned.catch(() => alignedTemplates.delete(key))
  if (alignedTemplates.size > KEPT_TEMPLATES) alignedTemplates.delete(alignedTemplates.keys().next().value!)
  return aligned
}

const FILLING_WAIT_MS = 120_000
const fillingTurn = createTurns()

export async function filledSnapshot(bytes: Buffer, snapshot: PhpRecord, logo: Buffer | null, images?: Record<string, Buffer>): Promise<Buffer> {
  const release = await fillingTurn(1, AbortSignal.timeout(FILLING_WAIT_MS))
  try {
    const aligned = await alignedTemplate(bytes, tableGrids(storedForm(snapshot.form)))
    return await fillDocx(aligned, { answers: new Map([...answersOf(snapshot), ...marksOf(snapshot)]), tables: tablesOf(snapshot), variables: variablesOf(snapshot), hidden: hiddenIn(snapshot), logo, images })
  } finally {
    release()
  }
}

export async function filledTemplate(snapshot: PhpRecord, logos: LogoSource, templates: WordTemplateSource, images?: Record<string, Buffer>): Promise<Buffer> {
  const template = wordTemplateOf(snapshot)
  if (template === null) throw new Error(WITHOUT_WORD_DOCUMENT)
  const { bytes, sha256 } = await templates(template)
  if (createHash("sha256").update(bytes).digest("hex") !== sha256) throw new Error("El documento de la plantilla no es el que se envió.")
  return filledSnapshot(bytes, snapshot, await facultyLogo(snapshot, logos), images)
}

export async function renderSyllabusDocuments(input: DocumentRenderInput, logos: LogoSource, convert: PdfConverter | null, templates: WordTemplateSource): Promise<DocumentBundle> {
  if (convert === null) throw new Error(WITHOUT_CONVERTER)
  const docx = await filledTemplate(input.snapshot, logos, templates, input.images)
  const pdf = await convert(docx, input.generatedAt, `Sílabo ${previewOwnerOf(input.snapshot.academic_context)?.subject ?? input.subject}`)
  return {
    docx: { format: "docx", mime: DOCX_MIME, extension: "docx", bytes: docx },
    pdf: { format: "pdf", mime: "application/pdf", extension: "pdf", bytes: pdf },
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
