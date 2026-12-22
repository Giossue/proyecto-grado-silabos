import { describe, expect, it } from "vitest"
import { documentReaderFrom } from "./documentReaders"

describe("who reads the support documents", () => {
  it("is the saved one, or DeepSeek when nothing valid is saved", () => {
    expect(documentReaderFrom("gemini")).toBe("gemini")
    for (const value of [undefined, null, "", "otro", 1, ["gemini"]]) expect(documentReaderFrom(value), JSON.stringify(value)).toBe("deepseek")
  })
})
