import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const load = async () => {
  vi.resetModules()
  return import("@/lib/skeletonDelay")
}

describe("espera de los esqueletos", () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it("todos los de una pantalla esperan 200 ms antes de verse", async () => {
    const { skeletonDelay, holdSkeleton } = await load()
    expect([skeletonDelay(), skeletonDelay()]).toEqual([200, 200])
    holdSkeleton()
  })

  it("si uno ya se veía y lo reemplaza otro, el nuevo sale enseguida, sin parpadear", async () => {
    const { skeletonDelay, holdSkeleton } = await load()
    skeletonDelay()
    const release = holdSkeleton()
    vi.advanceTimersByTime(120)
    expect(skeletonDelay()).toBe(80)
    vi.advanceTimersByTime(200)
    release()
    vi.advanceTimersByTime(20)
    expect(skeletonDelay()).toBe(0)
  })

  it("una carga nueva, más tarde, vuelve a esperar", async () => {
    const { skeletonDelay, holdSkeleton } = await load()
    skeletonDelay()
    holdSkeleton()()
    vi.advanceTimersByTime(5000)
    expect(skeletonDelay()).toBe(200)
  })
})
