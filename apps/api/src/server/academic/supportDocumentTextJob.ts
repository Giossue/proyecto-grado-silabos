import type { PrismaService } from "../../prisma/prisma.service"
import { pdfPageTexts } from "../files/pdfText"
import { storageWriter } from "../http/storageWriter"
import { uuid7 } from "../http/uuid7"
import { dispatch } from "../queue/dispatch"
import { defineJob } from "../queue/job"
import { dispatchSupportDocumentOutline } from "./supportDocumentOutlineJob"
import { extractSupportDocumentText, type SupportDocumentTextDeps } from "./supportDocumentText"
import { createSupportDocumentTextStore } from "./supportDocumentTextStore"
import { dispatchSupportDocumentVectors } from "./supportDocumentVectorJob"

export type SupportDocumentTextData = { documentId: string; originalId: string }

export function defaultSupportDocumentTextDeps(prisma: PrismaService): SupportDocumentTextDeps {
  return {
    store: createSupportDocumentTextStore(prisma),
    storage: storageWriter(),
    readPdf: pdfPageTexts,
    newId: uuid7,
    dispatchOutline: dispatchSupportDocumentOutline,
    dispatchVectors: dispatchSupportDocumentVectors,
    warn: (message, context) => console.warn(message, context),
  }
}

export function createSupportDocumentTextJob(deps: () => SupportDocumentTextDeps) {
  return defineJob<SupportDocumentTextData>({
    name: "ExtractSupportDocumentTextJob",
    queue: "documentos",
    tries: 2,
    timeout: 1800,
    backoff: [60],
    uniqueId: (data) => `${data.documentId}:${data.originalId}`,
    runsOnce: true,
    handle: (data) => extractSupportDocumentText(data.documentId, deps()),
    failed: (data, error) => deps().warn("No se pudo leer el texto del documento de apoyo.", { documento_apoyo_id: data.documentId, error: error.message }),
  })
}

export function supportDocumentTextJobOn(prisma: PrismaService) {
  return createSupportDocumentTextJob(() => defaultSupportDocumentTextDeps(prisma))
}

const dispatchedTextJob = createSupportDocumentTextJob(() => {
  throw new Error("ExtractSupportDocumentTextJob runs only in the worker, built with supportDocumentTextJobOn.")
})

export function dispatchSupportDocumentText(documentId: string, originalId: string): Promise<string> {
  return dispatch(dispatchedTextJob, { documentId, originalId })
}
