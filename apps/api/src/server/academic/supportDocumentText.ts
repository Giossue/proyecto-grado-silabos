import type { PdfPages } from "../files/pdfText"
import type { StorageWriter } from "../http/storageWriter"

export const CHUNK_CHARACTERS = 1500
export const MAX_CHUNKS = 5000

export type TextChunk = { page: number; position: number; text: string }

export type StoredFile = { disk: string; path: string }

/** The uploaded original and the PDF to read (the original when it is a PDF, otherwise its converted view). `null` means there is nothing to read yet; an .xlsx is read from its cells even before its view is ready. */
export type TextSource = { originalId: string; original: StoredFile; pdf: StoredFile | null }

export interface SupportDocumentTextStore {
  source(documentId: string): Promise<TextSource | null>
  replaceChunks(documentId: string, originalId: string, chunks: TextChunk[], newId: () => string): Promise<boolean>
}

export type SupportDocumentTextDeps = {
  store: SupportDocumentTextStore
  storage: StorageWriter
  readPdf: (pdf: Buffer) => Promise<PdfPages>
  readSpreadsheet: (content: Buffer) => Promise<string[]>
  newId: () => string
  dispatchOutline: (documentId: string, originalId: string) => Promise<unknown>
  warn: (message: string, context: Record<string, string>) => void
}

const tidy = (text: string): string =>
  text
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ")
    .split("\n")
    .map((line) => line.replace(/[ \t ]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()

function pieces(paragraph: string): string[] {
  if ([...paragraph].length <= CHUNK_CHARACTERS) return [paragraph]
  const sentences = paragraph.match(/[^.!?;:]+[.!?;:]*\s*/gu) ?? [paragraph]
  const out: string[] = []
  let current = ""
  for (const sentence of sentences) {
    for (let start = 0; start < sentence.length; start += CHUNK_CHARACTERS) {
      const part = sentence.slice(start, start + CHUNK_CHARACTERS)
      if (current !== "" && [...current].length + [...part].length > CHUNK_CHARACTERS) {
        out.push(current.trim())
        current = ""
      }
      current += part
    }
  }
  if (current.trim() !== "") out.push(current.trim())
  return out
}

/** Splits each page into chunks of up to CHUNK_CHARACTERS, keeping whole paragraphs together when they fit. */
export function chunksOf(pages: string[]): TextChunk[] {
  const chunks: TextChunk[] = []
  for (const [index, raw] of pages.entries()) {
    let current = ""
    const flush = () => {
      if (current.trim() !== "") chunks.push({ page: index + 1, position: chunks.length + 1, text: current.trim() })
      current = ""
    }
    for (const paragraph of tidy(raw).split(/\n\n/).flatMap(pieces)) {
      if (current !== "" && [...current].length + [...paragraph].length + 2 > CHUNK_CHARACTERS) flush()
      current = current === "" ? paragraph : `${current}\n\n${paragraph}`
    }
    flush()
  }
  return chunks
}

export async function extractSupportDocumentText(documentId: string, deps: SupportDocumentTextDeps): Promise<void> {
  const source = await deps.store.source(documentId)
  if (source === null) return
  let chunks: TextChunk[] = []
  if (source.original.path.toLowerCase().endsWith(".xlsx")) {
    try {
      chunks = chunksOf(await deps.readSpreadsheet(await deps.storage.get(source.original.disk, source.original.path))).slice(0, MAX_CHUNKS)
    } catch (error) {
      deps.warn("No se pudo leer el libro de Excel; se usa su vista en PDF.", { documento_apoyo_id: documentId, error: error instanceof Error ? error.message : String(error) })
    }
  }
  if (chunks.length === 0 && source.pdf !== null) {
    const read = await deps.readPdf(await deps.storage.get(source.pdf.disk, source.pdf.path))
    chunks = chunksOf(read.pages).slice(0, MAX_CHUNKS)
    if (read.ocrFailed.length > 0) deps.warn("No se pudo leer con OCR algunas páginas del documento de apoyo.", { documento_apoyo_id: documentId, paginas: read.ocrFailed.join(",") })
  }
  const saved = await deps.store.replaceChunks(documentId, source.originalId, chunks, deps.newId)
  if (!saved || chunks.length === 0) return
  try {
    await deps.dispatchOutline(documentId, source.originalId)
  } catch (error) {
    deps.warn("No se pudo encolar el índice del documento de apoyo.", { documento_apoyo_id: documentId, error: error instanceof Error ? error.message : String(error) })
  }
}
