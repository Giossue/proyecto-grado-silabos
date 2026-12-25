import { describe, expect, it } from "vitest"
import { trimEnds } from "./trimEnds"

describe("trimEnds", () => {
  it("da lo mismo que recortar con una expresión regular", () => {
    const letters = ["a", " ", "\t", ".", "é", "\0"]
    let seed = 7
    const next = (): string => letters[(seed = (seed * 1103515245 + 12345) % 2147483648) % letters.length]!
    for (let round = 0; round < 3000; round += 1) {
      const text = Array.from({ length: round % 12 }, next).join("")
      expect(trimEnds(text, " \t\0")).toBe(text.replace(/^[ \t\0]+|[ \t\0]+$/g, ""))
      expect(trimEnds(text, ". ", { start: false })).toBe(text.replace(/[. ]+$/, ""))
    }
  })

  it("no se demora con miles de espacios en medio", () => {
    const text = `a${" ".repeat(300_000)}a`
    const from = performance.now()
    expect(trimEnds(text, " ")).toBe(text)
    expect(performance.now() - from).toBeLessThan(300)
  })
})
