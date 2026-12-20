import { describe, expect, it } from "vitest"
import { parallelLabel } from "@/lib/parallelLabel"

describe("parallelLabel", () => {
  it("dice «Paralelo A», sin dos puntos", () => {
    expect(parallelLabel({ parallels: ["A"] })).toBe("Paralelo A")
    expect(parallelLabel({ parallels: ["A", "B"] })).toBe("Paralelos A, B")
    expect(parallelLabel({ parallels: [] })).toBe("")
  })
})
