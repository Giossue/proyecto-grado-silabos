import { describe, expect, it } from "vitest"
import { assistantProviderFrom } from "./assistantProviders"

describe("the AI of the teacher assistant", () => {
  it("is the saved one, or DeepSeek when nothing valid is saved", () => {
    expect(assistantProviderFrom("gemini")).toBe("gemini")
    for (const value of [undefined, null, "", "otro", 1, ["gemini"]]) expect(assistantProviderFrom(value), JSON.stringify(value)).toBe("deepseek")
  })
})
