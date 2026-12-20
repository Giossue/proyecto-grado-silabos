import { describe, expect, it } from "vitest"
import { stateAndSentLines } from "@/lib/reviewSubtitle"

describe("stateAndSentLines", () => {
  it("pone el estado en una línea y cuándo se envió debajo", () => {
    const lines = stateAndSentLines("En revisión", "2026-09-16T15:05:00Z")
    expect(lines).toHaveLength(2)
    expect(lines[0]).toBe("Estado: En revisión")
    expect(lines[1]).toMatch(/^Enviado el .*2026.*:/)
  })

  it("omite lo que no hay y deja las notas junto al estado", () => {
    expect(stateAndSentLines("Borrador", null)).toEqual(["Estado: Borrador"])
    expect(stateAndSentLines(null, null)).toEqual([])
    expect(stateAndSentLines("En revisión", null, ["Corrección solicitada por biblioteca"])).toEqual(["Estado: En revisión · Corrección solicitada por biblioteca"])
  })
})
