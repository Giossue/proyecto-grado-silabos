import type { JobTurn } from "../queue/dispatch"

export type SupportDocumentStage = "en_cola" | "leyendo" | "sin_lectura" | "listo"

export type StagedDocument = { id: string; originalId: string; indexed: boolean }

export type SupportDocumentStages = (documents: readonly StagedDocument[]) => Promise<SupportDocumentStage[]>

export type SupportDocumentStageDeps = {
  outlineTurn: (documentId: string, originalId: string) => Promise<JobTurn>
  readerReady: () => Promise<boolean>
}

const READING: Record<JobTurn, SupportDocumentStage> = { waiting: "en_cola", running: "leyendo", gone: "sin_lectura" }

export function supportDocumentStages(deps: SupportDocumentStageDeps): SupportDocumentStages {
  return async (documents) => {
    const reads = documents.some(({ indexed }) => !indexed) && (await deps.readerReady())
    return Promise.all(documents.map(async ({ id, originalId, indexed }): Promise<SupportDocumentStage> => (indexed || !reads ? "listo" : READING[await deps.outlineTurn(id, originalId)])))
  }
}
