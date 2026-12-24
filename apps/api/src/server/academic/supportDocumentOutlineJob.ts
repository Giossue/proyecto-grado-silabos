import { PDFDocument } from "pdf-lib"
import type { PrismaService } from "../../prisma/prisma.service"
import { assistantDocumentReaderOn } from "../ai/assistantProvider"
import { storageWriter } from "../http/storageWriter"
import { assistantInstructionsOn } from "../operations/systemSettings"
import { dispatch, jobTurn, type JobTurn } from "../queue/dispatch"
import { defineJob } from "../queue/job"
import { buildSupportDocumentOutline, type SupportDocumentOutlineDeps } from "./supportDocumentOutline"
import { createSupportDocumentOutlineStore } from "./supportDocumentOutlineStore"

export type SupportDocumentOutlineData = { documentId: string; originalId: string }

export function defaultSupportDocumentOutlineDeps(prisma: PrismaService): SupportDocumentOutlineDeps {
  return {
    store: createSupportDocumentOutlineStore(prisma),
    reader: () => assistantDocumentReaderOn(prisma),
    instructions: () => assistantInstructionsOn(prisma),
    file: (disk, path) => storageWriter().get(disk, path),
    pageCount: async (pdf) => (await PDFDocument.load(pdf, { ignoreEncryption: true, updateMetadata: false })).getPageCount(),
    now: Date.now,
    warn: (message, context) => console.warn(message, context),
  }
}

export function createSupportDocumentOutlineJob(deps: () => SupportDocumentOutlineDeps) {
  return defineJob<SupportDocumentOutlineData>({
    name: "BuildSupportDocumentOutlineJob",
    queue: "fichas",
    tries: 2,
    timeout: 1800,
    backoff: [60],
    uniqueId: (data) => `${data.documentId}:${data.originalId}`,
    runsOnce: true,
    handle: (data) => buildSupportDocumentOutline(data.documentId, data.originalId, deps()),
    failed: (data, error) => deps().warn("No se pudo armar el índice del documento de apoyo.", { documento_apoyo_id: data.documentId, error: error.message }),
  })
}

export function supportDocumentOutlineJobOn(prisma: PrismaService) {
  return createSupportDocumentOutlineJob(() => defaultSupportDocumentOutlineDeps(prisma))
}

const dispatchedOutlineJob = createSupportDocumentOutlineJob(() => {
  throw new Error("BuildSupportDocumentOutlineJob runs only in the worker, built with supportDocumentOutlineJobOn.")
})

export function dispatchSupportDocumentOutline(documentId: string, originalId: string): Promise<string> {
  return dispatch(dispatchedOutlineJob, { documentId, originalId })
}

export function supportDocumentOutlineTurn(documentId: string, originalId: string): Promise<JobTurn> {
  return jobTurn(dispatchedOutlineJob, { documentId, originalId })
}
