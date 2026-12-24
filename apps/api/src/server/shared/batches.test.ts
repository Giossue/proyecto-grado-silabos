import { describe, expect, it } from "vitest"
import { inBatches } from "./batches"

describe("work done a few at a time", () => {
  it("never starts more than allowed and gives the results in their order", async () => {
    let running = 0
    let most = 0
    const results = await inBatches([30, 5, 20, 1, 10], 2, async (ms, index) => {
      most = Math.max(most, ++running)
      await new Promise((resolve) => setTimeout(resolve, ms))
      running--
      return `${index}:${ms}`
    })
    expect(results).toEqual(["0:30", "1:5", "2:20", "3:1", "4:10"])
    expect(most).toBe(2)
  })
})
