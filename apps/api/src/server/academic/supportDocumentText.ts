import type { PdfPages } from "../files/pdfText"
import type { StorageWriter } from "../http/storageWriter"
import { chunksOf, type TextChunk } from "./supportDocumentChunks"

export type StoredFile = { disk: string; path: string }

/** The PDF to read: the original when it is a PDF, otherwise its converted view. `null` means there is nothing to read yet. */
export type TextSource = { originalId: string; pdf: StoredFile | null }

export interface SupportDocumentTextStore {
  source(documentId: string): Promise<TextSource | null>
  replaceChunks(documentId: string, originalId: string, chunks: TextChunk[], newId: () => string): Promise<boolean>
}

type Dispatch = (documentId: string, originalId: string) => Promise<unknown>

export type SupportDocumentTextDeps = {
  store: SupportDocumentTextStore
  storage: StorageWriter
  readPdf: (pdf: Buffer) => Promise<PdfPages>
  newId: () => string
  dispatchOutline: Dispatch
  dispatchVectors: Dispatch
  warn: (message: string, context: Record<string, string>) => void
}

export async function extractSupportDocumentText(documentId: string, deps: SupportDocumentTextDeps): Promise<void> {
  const source = await deps.store.source(documentId)
  if (source === null) return
  let chunks: TextChunk[] = []
  if (source.pdf !== null) {
    const read = await deps.readPdf(await deps.storage.get(source.pdf.disk, source.pdf.path))
    chunks = chunksOf(read.pages)
    if (read.ocrFailed.length > 0) deps.warn("No se pudo leer con OCR algunas páginas del documento de apoyo.", { documento_apoyo_id: documentId, paginas: read.ocrFailed.join(",") })
  }
  const saved = await deps.store.replaceChunks(documentId, source.originalId, chunks, deps.newId)
  if (!saved || chunks.length === 0) return
  const queue = async (dispatch: Dispatch, message: string): Promise<void> => {
    try {
      await dispatch(documentId, source.originalId)
    } catch (error) {
      deps.warn(message, { documento_apoyo_id: documentId, error: error instanceof Error ? error.message : String(error) })
    }
  }
  await queue(deps.dispatchVectors, "No se pudieron encolar los vectores del documento de apoyo.")
  await queue(deps.dispatchOutline, "No se pudo encolar el índice del documento de apoyo.")
}
