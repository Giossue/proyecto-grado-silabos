import type { PrismaService } from "../../prisma/prisma.service"
import { embedDocuments, embeddingsEnabled, embeddingsSettings } from "../ai/embeddings"
import { dispatch } from "../queue/dispatch"
import { defineJob } from "../queue/job"
import { embedSupportDocument, type SupportDocumentVectorDeps } from "./supportDocumentVectors"
import { createSupportDocumentVectorStore } from "./supportDocumentVectorStore"

export type SupportDocumentVectorData = { documentId: string; originalId: string }

export function createSupportDocumentVectorJob(deps: () => SupportDocumentVectorDeps) {
  return defineJob<SupportDocumentVectorData>({
    name: "EmbedSupportDocumentJob",
    queue: "documentos",
    tries: 4,
    timeout: 1800,
    backoff: [60, 600, 3600],
    uniqueId: (data) => `${data.documentId}:${data.originalId}`,
    runsOnce: true,
    handle: (data) => embedSupportDocument(data.documentId, data.originalId, deps()),
    failed: (data, error) => console.warn("No se pudieron guardar los vectores del documento de apoyo.", { documento_apoyo_id: data.documentId, error: error.message }),
  })
}

export function supportDocumentVectorJobOn(prisma: PrismaService) {
  return createSupportDocumentVectorJob(() => ({
    store: createSupportDocumentVectorStore(prisma),
    enabled: () => embeddingsEnabled(embeddingsSettings()),
    embed: (texts) => embedDocuments(texts),
  }))
}

const dispatchedVectorJob = createSupportDocumentVectorJob(() => {
  throw new Error("EmbedSupportDocumentJob runs only in the worker, built with supportDocumentVectorJobOn.")
})

export function dispatchSupportDocumentVectors(documentId: string, originalId: string): Promise<string> {
  return dispatch(dispatchedVectorJob, { documentId, originalId })
}
