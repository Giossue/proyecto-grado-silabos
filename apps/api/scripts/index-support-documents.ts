import "../src/config/load-env"
import { PrismaService } from "../src/prisma/prisma.service"
import { assistantDocumentReaderOn } from "../src/server/ai/assistantProvider"
import { queueMissingOutlines } from "../src/server/academic/supportDocumentOutline"
import { dispatchSupportDocumentOutline } from "../src/server/academic/supportDocumentOutlineJob"
import { createSupportDocumentOutlineStore } from "../src/server/academic/supportDocumentOutlineStore"
import { closeSharedQueues } from "../src/server/queue/dispatch"
import { sharedRedis } from "../src/server/redis/connection"

async function main(prisma: PrismaService): Promise<void> {
  const warn = (message: string, context: Record<string, string>): void => console.warn(JSON.stringify({ message: "documents-index-warning", warning: message, ...context }))
  const report = await queueMissingOutlines({
    store: createSupportDocumentOutlineStore(prisma),
    reader: () => assistantDocumentReaderOn(prisma),
    dispatch: dispatchSupportDocumentOutline,
    warn,
  })
  console.info(JSON.stringify({ message: report.available ? "documents-index-done" : "documents-index-ai-unavailable", ...report }))
  if (!report.available || report.failed > 0) process.exitCode = 1
}

const prisma = new PrismaService()

main(prisma)
  .catch((error: unknown) => {
    console.error(JSON.stringify({ message: "documents-index-failed", error: error instanceof Error ? error.message : String(error) }))
    process.exitCode = 1
  })
  .finally(async () => {
    await closeSharedQueues()
    sharedRedis().disconnect()
    await prisma.$disconnect()
  })
