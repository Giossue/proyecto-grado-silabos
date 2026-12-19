import { describe, expect, it } from "vitest"
import { parallelLabel } from "@/lib/parallelLabel"

describe("parallelLabel", () => {
  it("muestra el paralelo con su jornada, y sin ella si no la tiene", () => {
    expect(parallelLabel({ parallels: ["A"], shift: "Matutina" })).toBe("Paralelo: A · Matutina")
    expect(parallelLabel({ parallels: ["A", "B"] })).toBe("Paralelos: A, B")
    expect(parallelLabel({ parallels: [] })).toBe("")
  })
})
