import { describe, expect, it } from "vitest"
import { parallelLabel, parallelWithShift } from "@/lib/parallelLabel"

describe("parallelLabel", () => {
  it("dice «Paralelo A», sin dos puntos", () => {
    expect(parallelLabel({ parallels: ["A"] })).toBe("Paralelo A")
    expect(parallelLabel({ parallels: ["A", "B"] })).toBe("Paralelos A, B")
    expect(parallelLabel({ parallels: [] })).toBe("")
  })

  it("en el subtítulo suma la jornada si la tiene", () => {
    expect(parallelWithShift({ parallels: ["A"], shift: "Matutina" })).toBe("Paralelo A · Matutina")
    expect(parallelWithShift({ parallels: ["A"] })).toBe("Paralelo A")
  })
})
