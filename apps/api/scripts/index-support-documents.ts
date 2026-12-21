import "../src/config/load-env"
import { PrismaService } from "../src/prisma/prisma.service"
import { aiConfig } from "../src/server/ai/config"
import { queueMissingOutlines } from "../src/server/academic/supportDocumentOutline"
import { dispatchSupportDocumentOutline } from "../src/server/academic/supportDocumentOutlineJob"
import { createSupportDocumentOutlineStore } from "../src/server/academic/supportDocumentOutlineStore"
import { dispatchSupportDocumentText } from "../src/server/academic/supportDocumentTextJob"
import { dispatchSupportDocumentVectors } from "../src/server/academic/supportDocumentVectorJob"
import { queueDocuments } from "../src/server/academic/supportDocumentVectors"
import { createSupportDocumentVectorStore } from "../src/server/academic/supportDocumentVectorStore"
import { embeddingsEnabled, embeddingsSettings } from "../src/server/ai/embeddings"
import { closeSharedQueues } from "../src/server/queue/dispatch"

async function main(prisma: PrismaService): Promise<void> {
  const warn = (message: string, context: Record<string, string>): void => console.warn(JSON.stringify({ message: "documents-index-warning", warning: message, ...context }))
  const store = createSupportDocumentVectorStore(prisma)
  const texts = await queueDocuments(await store.unread(), dispatchSupportDocumentText, warn)
  console.info(JSON.stringify({ message: "documents-text-done", ...texts }))
  const available = embeddingsEnabled(embeddingsSettings())
  const vectors = await queueDocuments(available ? await store.missing() : [], dispatchSupportDocumentVectors, warn)
  console.info(JSON.stringify({ message: available ? "documents-vectors-done" : "documents-vectors-unavailable", ...vectors }))
  const report = await queueMissingOutlines({
    store: createSupportDocumentOutlineStore(prisma),
    config: () => aiConfig(),
    dispatch: dispatchSupportDocumentOutline,
    warn,
  })
  console.info(JSON.stringify({ message: report.available ? "documents-index-done" : "documents-index-ai-unavailable", ...report }))
  if (!report.available || report.failed > 0 || !available || texts.failed > 0 || vectors.failed > 0) process.exitCode = 1
}

const prisma = new PrismaService()

main(prisma)
  .catch((error: unknown) => {
    console.error(JSON.stringify({ message: "documents-index-failed", error: error instanceof Error ? error.message : String(error) }))
    process.exitCode = 1
  })
  .finally(async () => {
    await closeSharedQueues()
    await prisma.$disconnect()
  })
