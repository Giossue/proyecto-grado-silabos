import "../src/config/load-env"
import { PrismaService } from "../src/prisma/prisma.service"
import { aiConfig } from "../src/server/ai/config"
import { queueDocuments, unreadDocuments } from "../src/server/academic/supportDocumentBackfill"
import { queueMissingOutlines } from "../src/server/academic/supportDocumentOutline"
import { dispatchSupportDocumentOutline } from "../src/server/academic/supportDocumentOutlineJob"
import { createSupportDocumentOutlineStore } from "../src/server/academic/supportDocumentOutlineStore"
import { dispatchSupportDocumentText } from "../src/server/academic/supportDocumentTextJob"
import { closeSharedQueues } from "../src/server/queue/dispatch"

async function main(prisma: PrismaService): Promise<void> {
  const warn = (message: string, context: Record<string, string>): void => console.warn(JSON.stringify({ message: "documents-index-warning", warning: message, ...context }))
  const texts = await queueDocuments(await unreadDocuments(prisma), dispatchSupportDocumentText, warn)
  console.info(JSON.stringify({ message: "documents-text-done", ...texts }))
  const report = await queueMissingOutlines({
    store: createSupportDocumentOutlineStore(prisma),
    config: () => aiConfig(),
    dispatch: dispatchSupportDocumentOutline,
    warn,
  })
  console.info(JSON.stringify({ message: report.available ? "documents-index-done" : "documents-index-ai-unavailable", ...report }))
  if (!report.available || report.failed > 0 || texts.failed > 0) process.exitCode = 1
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
