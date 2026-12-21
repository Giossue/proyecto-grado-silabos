import { plainText } from "./supportDocumentChunks"

const SAVE_BATCH = 16

export type VectorlessChunk = { id: string; text: string }
export type MissingVectors = { documentId: string; originalId: string }

export interface SupportDocumentVectorStore {
  pending(documentId: string, originalId: string): Promise<VectorlessChunk[]>
  save(rows: { id: string; vector: number[] }[]): Promise<void>
  missing(): Promise<MissingVectors[]>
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

export type VectorBackfillDeps = {
  store: Pick<SupportDocumentVectorStore, "missing">
  enabled: () => boolean
  dispatch: (documentId: string, originalId: string) => Promise<unknown>
  warn: (message: string, context: Record<string, string>) => void
}

export type VectorBackfill = { available: boolean; pending: number; dispatched: number; failed: number }

export async function queueMissingVectors(deps: VectorBackfillDeps): Promise<VectorBackfill> {
  const missing = await deps.store.missing()
  if (!deps.enabled()) return { available: false, pending: missing.length, dispatched: 0, failed: 0 }
  let dispatched = 0
  for (const document of missing) {
    try {
      await deps.dispatch(document.documentId, document.originalId)
      dispatched++
    } catch (error) {
      deps.warn("No se pudieron encolar los vectores del documento de apoyo.", { documento_apoyo_id: document.documentId, error: error instanceof Error ? error.message : String(error) })
    }
  }
  return { available: true, pending: missing.length, dispatched, failed: missing.length - dispatched }
}
