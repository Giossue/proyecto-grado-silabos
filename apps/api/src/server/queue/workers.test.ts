// @vitest-environment node
import { Queue, type Worker } from "bullmq"
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest"
import { clearPrefix, testRedis, testRedisUrl } from "../redis/testing"
import type { QueueName } from "./config"
import { createDispatcher, jobTurn } from "./dispatch"
import { defineJob } from "./job"
import { createWorkers } from "./workers"

const PREFIX = "t11a-test:workers"
const LOCK_PREFIX = "t11a-test:workers-locks:"

async function until(condition: () => boolean | Promise<boolean>, timeout = 5000) {
  const start = Date.now()
  while (!(await condition())) {
    if (Date.now() - start > timeout) throw new Error("Timed out waiting for the worker.")
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

describe.skipIf(testRedisUrl() === null)("createWorkers", () => {
  const redis = testRedis()
  const queues = new Map<QueueName, Queue>()
  const queueFor = (name: QueueName) => {
    if (!queues.has(name)) queues.set(name, new Queue(name, { connection: redis, prefix: PREFIX }))
    return queues.get(name) as Queue
  }
  const dispatcher = createDispatcher(queueFor)
  let workers: Worker[] = []

  const start = (jobs: Parameters<typeof createWorkers>[0]["jobs"]) => {
    workers = createWorkers({ jobs, connectionUrl: testRedisUrl() as string, prefix: PREFIX, lockPrefix: LOCK_PREFIX, redis, retryAfter: 60, log: () => {} })
  }

  beforeEach(async () => {
    await clearPrefix(redis, PREFIX)
    await clearPrefix(redis, LOCK_PREFIX)
  })
  afterEach(async () => {
    await Promise.all(workers.map((worker) => worker.close()))
    workers = []
  })
  afterAll(async () => {
    await clearPrefix(redis, PREFIX)
    await clearPrefix(redis, LOCK_PREFIX)
    await Promise.all([...queues.values()].map((queue) => queue.close()))
    await redis.quit()
  })

  it("processes a job dispatched twice with the same unique id only once and removes it", async () => {
    const handled: string[] = []
    const job = defineJob<{ key: string }>({ name: "Smoke", queue: "critica", uniqueId: (data) => data.key, runsOnce: true, handle: async (data) => void handled.push(data.key) })
    await dispatcher.dispatch(job, { key: "smoke:1" })
    await dispatcher.dispatch(job, { key: "smoke:1" })
    start([job])
    await until(() => handled.length === 1)
    await until(async () => (await queueFor("critica").count()) === 0)
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(handled).toEqual(["smoke:1"])
    expect(await queueFor("critica").getJobCounts("completed", "failed", "active")).toEqual({ completed: 0, failed: 0, active: 0 })
  })

  it("says whether a job waits, runs or is gone, also between two attempts", async () => {
    let finish = (): void => {}
    const attempts: number[] = []
    const job = defineJob<{ id: string }>({
      name: "Card",
      queue: "fichas",
      tries: 2,
      backoff: 60,
      uniqueId: (data) => data.id,
      handle: async (data, context) => {
        attempts.push(context.attempt)
        await new Promise<void>((resolve) => (finish = resolve))
        if (data.id === "d-1:fails") throw new Error("the reader is down")
      },
    })
    const turn = (id: string) => jobTurn(job, { id }, queueFor)

    expect(await turn("d-1:o-1")).toBe("gone")
    await dispatcher.dispatch(job, { id: "d-1:o-1" })
    expect(await turn("d-1:o-1")).toBe("waiting")
    start([job])
    await until(() => attempts.length === 1)
    expect(await turn("d-1:o-1")).toBe("running")
    expect(await turn("d-1:other")).toBe("gone")
    finish()
    await until(async () => (await turn("d-1:o-1")) === "gone")

    await dispatcher.dispatch(job, { id: "d-1:fails" })
    await until(() => attempts.length === 2)
    finish()
    await until(async () => (await turn("d-1:fails")) !== "running")
    expect(await turn("d-1:fails")).toBe("waiting")
  })

  it("retries up to tries, then calls failed() once and keeps no failed job", async () => {
    const attempts: number[] = []
    const failures: string[] = []
    const job = defineJob<{ id: string }>({
      name: "Flaky",
      queue: "general",
      tries: 2,
      backoff: 0,
      handle: async (_data, context) => {
        attempts.push(context.attempt)
        throw new Error("SMTP is down")
      },
      failed: (data, error) => void failures.push(`${data.id}: ${error.message}`),
    })
    await dispatcher.dispatch(job, { id: "m-1" })
    start([job])
    await until(() => failures.length === 1)
    expect(attempts).toEqual([1, 2])
    expect(failures).toEqual(["m-1: SMTP is down"])
    expect(await queueFor("general").getJobCounts("failed", "wait", "delayed")).toEqual({ failed: 0, wait: 0, delayed: 0 })
  })

  it("answers several teachers at once in the queue of the assistant, while the others run one job at a time", async () => {
    const running = { ia: 0, general: 0 }
    const most = { ia: 0, general: 0 }
    let done = 0
    const slow = (queue: "ia" | "general") =>
      defineJob<{ id: number }>({
        name: `Slow-${queue}`,
        queue,
        handle: async () => {
          running[queue] += 1
          most[queue] = Math.max(most[queue], running[queue])
          await new Promise((resolve) => setTimeout(resolve, 80))
          running[queue] -= 1
          done += 1
        },
      })
    const jobs = [slow("ia"), slow("general")]
    for (const job of jobs) for (const id of [1, 2, 3]) await dispatcher.dispatch(job, { id })
    start(jobs)
    await until(() => done === 6)
    expect(most).toEqual({ ia: 3, general: 1 })
  })

  it("recovers when a later attempt succeeds and does not call failed()", async () => {
    let calls = 0
    const failures: string[] = []
    const job = defineJob<null>({
      name: "Recovers",
      queue: "ia",
      backoff: 0,
      handle: async () => {
        calls += 1
        if (calls < 3) throw new Error("try again")
      },
      failed: () => void failures.push("failed"),
    })
    await dispatcher.dispatch(job, null)
    start([job])
    await until(() => calls === 3)
    await until(async () => (await queueFor("ia").count()) === 0)
    expect(failures).toEqual([])
  })
})
