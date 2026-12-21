// @vitest-environment node
import { Queue, type Worker } from "bullmq"
import { afterAll, afterEach, describe, expect, it } from "vitest"
import type { PrismaService } from "../../prisma/prisma.service"
import { clearPrefix, testRedis, testRedisUrl } from "../redis/testing"
import { createDispatcher } from "./dispatch"
import { defineJob } from "./job"
import { registeredJobsOn } from "./registry"
import { createWorkers, type WorkerEvent } from "./workers"

const PREFIX = "t11-test:registry"
const LOCK_PREFIX = "t11-test:registry-locks:"

describe("the jobs the worker processes", () => {
  const jobs = registeredJobsOn({} as PrismaService)

  it("keeps the earlier jobs and the answer of the teacher assistant, without the removed template assistant", () => {
    expect(jobs.map((job) => job.name)).toEqual([
      "PlatformSmokeJob",
      "SendQueuedMailable",
      "GenerateSyllabusExportJob",
      "PrepareSupportDocumentViewJob",
      "ExtractSupportDocumentTextJob",
      "BuildSupportDocumentOutlineJob",
      "EmbedSupportDocumentJob",
      "AnswerTeacherAssistantJob",
    ])
  })

  it("reads the text of a support document on the documents queue, tied to its file", () => {
    const job = jobs.find((candidate) => candidate.name === "ExtractSupportDocumentTextJob")!

    expect(job).toMatchObject({ queue: "documentos", tries: 2, timeout: 1800, runsOnce: true })
    expect(job.uniqueId!({ documentId: "d-1", originalId: "o-1" } as never)).toBe("d-1:o-1")
    expect(job.failed).toBeTypeOf("function")
  })

  it("keeps the vectors of support documents on their own queue, so a long document never delays an export or an email", () => {
    const vectors = jobs.filter((candidate) => candidate.queue === "vectores")

    expect(vectors.map((job) => job.name)).toEqual(["EmbedSupportDocumentJob"])
    expect(vectors[0]).toMatchObject({ tries: 4, timeout: 1800, backoff: [60, 600, 3600], runsOnce: true })
  })

  it("answers a teacher once, on the AI queue", () => {
    const job = jobs.find((candidate) => candidate.name === "AnswerTeacherAssistantJob")!

    expect(job).toMatchObject({ queue: "ia", tries: 1, timeout: 300, runsOnce: true })
    expect(job.uniqueId!({ messageId: "m-1" } as never)).toBe("m-1")
    expect(job.failed).toBeTypeOf("function")
  })
})

describe.skipIf(testRedisUrl() === null)("an answer of the removed template assistant left in the AI queue", () => {
  const redis = testRedis()
  const queue = new Queue("ia", { connection: redis, prefix: PREFIX })
  let workers: Worker[] = []

  afterEach(async () => {
    await Promise.all(workers.map((worker) => worker.close()))
    workers = []
  })
  afterAll(async () => {
    await clearPrefix(redis, PREFIX)
    await clearPrefix(redis, LOCK_PREFIX)
    await queue.close()
    await redis.quit()
  })

  it("fails once as an unknown job, without running anything, and the worker keeps going", async () => {
    await clearPrefix(redis, PREFIX)
    await clearPrefix(redis, LOCK_PREFIX)
    const old = defineJob<{ messageId: string }>({ name: "AnswerTemplateAssistantJob", queue: "ia", tries: 1, timeout: 300, uniqueId: (data) => data.messageId, runsOnce: true, handle: async () => {} })
    const id = await createDispatcher(() => queue).dispatch(old, { messageId: "m-plantilla" })
    const events: WorkerEvent[] = []
    workers = createWorkers({ jobs: registeredJobsOn({} as PrismaService), connectionUrl: testRedisUrl() as string, prefix: PREFIX, lockPrefix: LOCK_PREFIX, redis, retryAfter: 60, queues: ["ia"], log: (event) => events.push(event) })

    const started = Date.now()
    while (events.length === 0) {
      if (Date.now() - started > 5000) throw new Error("Timed out waiting for the worker.")
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    await new Promise((resolve) => setTimeout(resolve, 100))

    expect(events).toEqual([{ event: "failed", job: "AnswerTemplateAssistantJob", id, attempt: 1, message: "Unknown job AnswerTemplateAssistantJob." }])
    expect(await queue.getJobCounts("waiting", "delayed", "active", "completed", "failed")).toEqual({ waiting: 0, delayed: 0, active: 0, completed: 0, failed: 0 })
    expect(workers.every((worker) => worker.isRunning())).toBe(true)
  })
})
