import { plainText } from "./supportDocumentChunks"

const SAVE_BATCH = 16

export type VectorlessChunk = { id: string; text: string }
export type DocumentFile = { documentId: string; originalId: string }

export interface SupportDocumentVectorStore {
  pending(documentId: string, originalId: string): Promise<VectorlessChunk[]>
  save(rows: { id: string; vector: number[] }[]): Promise<void>
  missing(): Promise<DocumentFile[]>
  unread(): Promise<DocumentFile[]>
}

export type SupportDocumentVectorDeps = {
  store: SupportDocumentVectorStore
  enabled: () => boolean
  embed: (texts: string[]) => Promise<number[][]>
}

export async function embedSupportDocument(documentId: string, originalId: string, deps: SupportDocumentVectorDeps): Promise<void> {
  if (!deps.enabled()) return
  const chunks = await deps.store.pending(documentId, originalId)
  for (let start = 0; start < chunks.length; start += SAVE_BATCH) {
    const batch = chunks.slice(start, start + SAVE_BATCH)
    const vectors = await deps.embed(batch.map((chunk) => plainText(chunk.text)))
    await deps.store.save(batch.map((chunk, index) => ({ id: chunk.id, vector: vectors[index] })))
  }
}

export type QueueReport = { pending: number; dispatched: number; failed: number }

export async function queueDocuments(documents: DocumentFile[], dispatch: (documentId: string, originalId: string) => Promise<unknown>, warn: (message: string, context: Record<string, string>) => void): Promise<QueueReport> {
  let dispatched = 0
  for (const document of documents) {
    try {
      await dispatch(document.documentId, document.originalId)
      dispatched++
    } catch (error) {
      warn("No se pudo encolar un documento de apoyo.", { documento_apoyo_id: document.documentId, error: error instanceof Error ? error.message : String(error) })
    }
  }
  return { pending: documents.length, dispatched, failed: documents.length - dispatched }
}
