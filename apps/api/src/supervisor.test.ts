// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { apiProcesses } from "./config/processes"
import { HEALTHY_AFTER_MS, MAX_FAILED_STARTS, RESTART_DELAY_MS, superviseProcesses, type ProcessCluster, type SupervisorHost } from "./supervisor"

type Worker = ReturnType<ProcessCluster["fork"]>
type ExitListener = Parameters<ProcessCluster["on"]>[1]

function world(processes: number) {
  const workers: Worker[] = []
  const signals: string[] = []
  const exits: number[] = []
  const handlers = new Map<string, (signal: NodeJS.Signals) => void>()
  let onExit: ExitListener = () => undefined
  const cluster: ProcessCluster = {
    fork: () => {
      const id = workers.length + 1
      const worker = { id, process: { pid: 100 + id, kill: (signal: NodeJS.Signals) => signals.push(`${id}:${signal}`) } }
      workers.push(worker)
      return worker
    },
    on: (_event, listener) => {
      onExit = listener
    },
  }
  const host: SupervisorHost = { once: (event, listener) => handlers.set(event, listener), exit: (code) => exits.push(code) }
  superviseProcesses(cluster, processes, host)
  return { workers, signals, exits, stop: (signal: NodeJS.Signals) => handlers.get(signal)!(signal), fall: (index: number) => onExit(workers[index]!, 1, null) }
}

describe("API process supervisor", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(console, "error").mockImplementation(() => undefined)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it("starts the configured processes and replaces the one that falls", () => {
    const { workers, exits, fall } = world(2)
    expect(workers).toHaveLength(2)
    vi.advanceTimersByTime(HEALTHY_AFTER_MS)
    fall(0)
    expect(workers).toHaveLength(2)
    vi.advanceTimersByTime(RESTART_DELAY_MS)
    expect(workers).toHaveLength(3)
    expect(exits).toEqual([])
  })

  it("gives up with an error when the processes keep falling right after starting", () => {
    const { workers, exits, fall } = world(1)
    for (let attempt = 0; attempt < MAX_FAILED_STARTS; attempt += 1) {
      fall(attempt)
      vi.advanceTimersByTime(RESTART_DELAY_MS)
    }
    expect(workers).toHaveLength(MAX_FAILED_STARTS)
    expect(exits).toEqual([1])
  })

  it("forgets earlier failures once a process stays up", () => {
    const { exits, fall } = world(1)
    for (let attempt = 0; attempt < MAX_FAILED_STARTS * 2; attempt += 1) {
      vi.advanceTimersByTime(attempt % 2 === 0 ? HEALTHY_AFTER_MS : 0)
      fall(attempt)
      vi.advanceTimersByTime(RESTART_DELAY_MS)
    }
    expect(exits).toEqual([])
  })

  it("passes the stop signal to every process, waits for them and starts no more", () => {
    const { workers, signals, exits, stop, fall } = world(2)
    stop("SIGTERM")
    stop("SIGINT")
    expect(signals).toEqual(["1:SIGTERM", "2:SIGTERM"])
    fall(0)
    expect(exits).toEqual([])
    fall(1)
    vi.advanceTimersByTime(RESTART_DELAY_MS)
    expect(exits).toEqual([0])
    expect(workers).toHaveLength(2)
  })

  it("does not start a replacement that was waiting when the stop signal arrives", () => {
    const { workers, exits, stop, fall } = world(1)
    fall(0)
    stop("SIGTERM")
    vi.advanceTimersByTime(RESTART_DELAY_MS)
    expect(workers).toHaveLength(1)
    expect(exits).toEqual([0])
  })

  it("reads the number of processes and falls back to one", () => {
    expect([undefined, "2", "0", "-1", "dos", "1.5", ""].map((value) => apiProcesses({ API_PROCESSES: value }))).toEqual([1, 2, 1, 1, 1, 1, 1])
  })
})
