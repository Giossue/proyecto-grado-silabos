// @vitest-environment node
import { ASSISTANT_MODELS } from "@silabos/shared/lib/assistantProviders"
import { describe, expect, it } from "vitest"
import { costOf } from "./cost"

const usage = { prompt: 1_000_000, cached: 400_000, completion: 100_000 }
const quiet = Date.UTC(2026, 11, 24, 15)

describe("what an answer costs", () => {
  it("charges new tokens, cached tokens and what the model writes at their own price", () => {
    expect(costOf("gemini-helium", usage, quiet)).toBeCloseTo(0.6 * 1.5 + 0.4 * 0.075 + 0.1 * 7.5, 9)
    expect(costOf("deepseek-v4-pro", usage, quiet)).toBeCloseTo(0.6 * 0.66 + 0.4 * 0.022 + 0.1 * 1.98, 9)
    expect(costOf("gemini-helium", { prompt: 0, cached: 0, completion: 0 }, quiet)).toBe(0)
  })

  it("doubles DeepSeek in its busy hours, Monday to Friday, and never Gemini", () => {
    const at = (day: number, hour: number) => costOf("deepseek-flash", usage, Date.UTC(2026, 11, day, hour)) / costOf("deepseek-flash", usage, quiet)
    expect([[24, 1], [24, 3], [24, 6], [24, 9]].map(([day, hour]) => at(day, hour))).toEqual([2, 2, 2, 2])
    expect([[24, 0], [24, 4], [24, 10], [26, 2], [27, 7]].map(([day, hour]) => at(day, hour))).toEqual([1, 1, 1, 1, 1])
    expect(costOf("gemini-helium", usage, Date.UTC(2026, 11, 24, 2))).toBe(costOf("gemini-helium", usage, quiet))
  })

  it("knows the price of every model Administration can choose, and charges nothing for one it does not know", () => {
    for (const { id, price } of Object.values(ASSISTANT_MODELS).flat()) {
      expect(costOf(id, usage, quiet), id).toBeGreaterThan(0)
      expect(price.cached, id).toBeLessThan(price.input)
    }
    expect(costOf("simulador", usage, quiet)).toBe(0)
  })
})
