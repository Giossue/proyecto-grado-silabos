import { DocumentReaderUnavailable, READER_INSTRUCTIONS, type DocumentReader } from "../ai/documentReader"
import { isRecord } from "../configuration/phpValues"

export const OUTLINE_MAX_SECTIONS = 80
export const OUTLINE_TITLE_CHARACTERS = 150
export const OUTLINE_SUMMARY_CHARACTERS = 300
export const OUTLINE_SECONDS = 240

export type OutlineSection = { titulo: string; desde: number; hasta: number; resumen: string }
export type DocumentOutline = { resumen: string; secciones: OutlineSection[] }

export type StoredFile = { fileId: string; disk: string; path: string }
export type OutlineSource = { originalId: string; title: string; indexed: boolean; pdf: StoredFile | null }
export type MissingOutline = { documentId: string; originalId: string }

export interface SupportDocumentOutlineStore {
  source(documentId: string): Promise<OutlineSource | null>
  saveOutline(documentId: string, originalId: string, outline: DocumentOutline): Promise<boolean>
  missing(): Promise<MissingOutline[]>
}

type Warn = (message: string, context: Record<string, string>) => void

export type SupportDocumentOutlineDeps = {
  store: SupportDocumentOutlineStore
  reader: () => Promise<DocumentReader | null>
  file: (disk: string, path: string) => Promise<Buffer>
  pageCount: (pdf: Buffer) => Promise<number>
  warn: Warn
}

export type OutlineBackfillDeps = {
  store: Pick<SupportDocumentOutlineStore, "missing">
  reader: () => Promise<DocumentReader | null>
  dispatch: (documentId: string, originalId: string) => Promise<unknown>
  warn: Warn
}

export type OutlineBackfill = { available: boolean; pending: number; dispatched: number; failed: number }

const oneLine = (text: string): string => text.replace(/\s+/gu, " ").trim()
const cut = (text: string, limit: number): string => [...text].slice(0, limit).join("").trim()
const isPage = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value)

function question(pages: number): string {
  return [
    `Arma el índice de este documento de ${pages} páginas para que otro asistente sepa cuándo consultarlo.`,
    "Responde solo con un objeto JSON, sin texto antes ni después, con esta forma:",
    '{"resumen": "de qué trata y para qué sirve, en una línea", "secciones": [{"titulo": "título tal como aparece", "desde": 1, "hasta": 2, "resumen": "una línea"}]}',
    `Pon los capítulos y secciones en su orden, hasta ${OUTLINE_MAX_SECTIONS}. «desde» y «hasta» son números de página del archivo, de 1 a ${pages}. Si una parte no tiene título, ponle uno breve con su tema.`,
    "En los resúmenes no pongas páginas ni datos personales.",
  ].join("\n")
}

function outlineFrom(answer: string, pages: number): DocumentOutline | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(answer.slice(answer.indexOf("{"), answer.lastIndexOf("}") + 1))
  } catch {
    return null
  }
  if (!isRecord(parsed)) return null
  const secciones = (Array.isArray(parsed.secciones) ? parsed.secciones : []).flatMap((item: unknown): OutlineSection[] => {
    if (!isRecord(item) || typeof item.titulo !== "string" || typeof item.resumen !== "string") return []
    const { desde, hasta } = item
    const titulo = oneLine(item.titulo)
    if (titulo === "" || [...titulo].length > OUTLINE_TITLE_CHARACTERS) return []
    if (!isPage(desde) || !isPage(hasta) || desde < 1 || hasta > pages || desde > hasta) return []
    return [{ titulo, desde, hasta, resumen: cut(oneLine(item.resumen), OUTLINE_SUMMARY_CHARACTERS) }]
  })
  const resumen = typeof parsed.resumen === "string" ? cut(oneLine(parsed.resumen), OUTLINE_SUMMARY_CHARACTERS) : ""
  if (resumen === "" && secciones.length === 0) return null
  return { resumen, secciones: secciones.sort((left, right) => left.desde - right.desde).slice(0, OUTLINE_MAX_SECTIONS) }
}

export async function buildSupportDocumentOutline(documentId: string, originalId: string, deps: SupportDocumentOutlineDeps): Promise<void> {
  const source = await deps.store.source(documentId)
  if (source === null || source.originalId !== originalId || source.indexed || source.pdf === null) return
  const reader = await deps.reader()
  if (reader === null) return
  const pdf = await deps.file(source.pdf.disk, source.pdf.path)
  const pages = await deps.pageCount(pdf)
  const answer = await reader.read({
    instructions: READER_INSTRUCTIONS,
    question: question(pages),
    documents: [{ number: 1, title: source.title, fileId: source.pdf.fileId, pdf }],
    seconds: OUTLINE_SECONDS,
  })
  const outline = outlineFrom(answer, pages)
  if (outline === null) throw new DocumentReaderUnavailable("la IA no devolvió un índice válido.")
  await deps.store.saveOutline(documentId, originalId, outline)
}

export async function queueMissingOutlines(deps: OutlineBackfillDeps): Promise<OutlineBackfill> {
  const missing = await deps.store.missing()
  if ((await deps.reader()) === null) return { available: false, pending: missing.length, dispatched: 0, failed: 0 }
  let dispatched = 0
  for (const document of missing) {
    try {
      await deps.dispatch(document.documentId, document.originalId)
      dispatched++
    } catch (error) {
      deps.warn("No se pudo encolar el índice del documento de apoyo.", { documento_apoyo_id: document.documentId, error: error instanceof Error ? error.message : String(error) })
    }
  }
  return { available: true, pending: missing.length, dispatched, failed: missing.length - dispatched }
}
