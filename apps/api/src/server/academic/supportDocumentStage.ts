import type { JobTurn } from "../queue/dispatch"
import { VIEW_PENDING, VIEW_READY } from "./supportDocumentWrites"

export type SupportDocumentStage = "en_cola" | "preparando_vista" | "sin_vista" | "en_cola_lectura" | "leyendo" | "sin_lectura" | "listo"

export type StagedDocument = { id: string; originalId: string; view: string; indexed: boolean }

export type SupportDocumentStages = (documents: readonly StagedDocument[]) => Promise<SupportDocumentStage[]>

export type SupportDocumentStageDeps = {
  viewTurn: (documentId: string, originalId: string) => Promise<JobTurn>
  outlineTurn: (documentId: string, originalId: string) => Promise<JobTurn>
  readerReady: () => Promise<boolean>
}

const READING: Record<JobTurn, SupportDocumentStage> = { waiting: "en_cola_lectura", running: "leyendo", gone: "sin_lectura" }

export function supportDocumentStages(deps: SupportDocumentStageDeps): SupportDocumentStages {
  return async (documents) => {
    const unread = documents.some(({ view, indexed }) => view === VIEW_READY && !indexed)
    const reads = unread && (await deps.readerReady())
    return Promise.all(
      documents.map(async ({ id, originalId, view, indexed }): Promise<SupportDocumentStage> => {
        if (view === VIEW_PENDING) return (await deps.viewTurn(id, originalId)) === "running" ? "preparando_vista" : "en_cola"
        if (view !== VIEW_READY) return "sin_vista"
        if (indexed || !reads) return "listo"
        return READING[await deps.outlineTurn(id, originalId)]
      }),
    )
  }
}
