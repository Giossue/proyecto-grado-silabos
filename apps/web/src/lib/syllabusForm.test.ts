import { describe, expect, it } from "vitest"
import { fieldTitle, labelShown } from "@/lib/syllabusForm"

describe("labelShown", () => {
  it("muestra el nombre del campo aunque sea idéntico al título de la sección", () => {
    expect(labelShown({ label: "Descripción" })).toBe(true)
    expect(labelShown({ label: "Objetivo" })).toBe(true)
  })

  it("no muestra un nombre vacío y el campo toma el título de la sección", () => {
    expect(labelShown({ label: "   " })).toBe(false)
    expect(fieldTitle({ label: "  " }, { title: "Descripción" })).toBe("Descripción")
    expect(fieldTitle({ label: " Objetivo " }, { title: "Descripción" })).toBe("Objetivo")
  })
})
