export const HEALTHY_AFTER_MS = 10_000
export const RESTART_DELAY_MS = 1_000
export const MAX_FAILED_STARTS = 5

type SupervisedProcess = { id: number; process: { pid?: number; kill(signal: NodeJS.Signals): unknown } }

export interface ProcessCluster {
  fork(): SupervisedProcess
  on(event: "exit", listener: (worker: SupervisedProcess, code: number | null, signal: string | null) => void): unknown
}

export interface SupervisorHost {
  once(event: NodeJS.Signals, listener: (signal: NodeJS.Signals) => void): unknown
  exit(code: number): void
}

type Running = { worker: SupervisedProcess; startedAt: number }

export function superviseProcesses(cluster: ProcessCluster, processes: number, host: SupervisorHost, now: () => number = Date.now): void {
  const running = new Map<number, Running>()
  let closing = false
  let failedStarts = 0

  const launch = (): void => {
    if (closing) return
    const worker = cluster.fork()
    running.set(worker.id, { worker, startedAt: now() })
  }

  const signalAll = (signal: NodeJS.Signals): void => {
    closing = true
    for (const { worker } of running.values()) worker.process.kill(signal)
  }

  const close = (signal: NodeJS.Signals): void => {
    if (closing) return
    signalAll(signal)
    if (running.size === 0) host.exit(0)
  }

  cluster.on("exit", (worker, code, signal) => {
    const startedAt = running.get(worker.id)?.startedAt ?? now()
    running.delete(worker.id)
    if (closing) {
      if (running.size === 0) host.exit(0)
      return
    }
    failedStarts = now() - startedAt < HEALTHY_AFTER_MS ? failedStarts + 1 : 0
    console.error(JSON.stringify({ message: "api-process-exited", pid: worker.process.pid, code, signal, failed_starts: failedStarts }))
    if (failedStarts >= MAX_FAILED_STARTS) {
      signalAll("SIGTERM")
      host.exit(1)
      return
    }
    setTimeout(launch, RESTART_DELAY_MS)
  })

  host.once("SIGTERM", close)
  host.once("SIGINT", close)
  for (let index = 0; index < processes; index += 1) launch()
}
