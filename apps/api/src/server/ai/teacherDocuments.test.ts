// @vitest-environment node
import { describe, expect, it } from "vitest"
import { searchTerms } from "./teacherDocuments"

describe("the words of a document search", () => {
  it("joins the words with OR, without accents or punctuation and without repeating them", () => {
    expect(searchTerms("¿Evaluación del EXAMEN final? examen, año")).toBe("evaluacion | del | examen | final | ano")
  })

  it("drops one-letter words and keeps at most twelve", () => {
    expect(searchTerms("a y o")).toBe("")
    expect(searchTerms(Array.from({ length: 20 }, (_, index) => `palabra${index}`).join(" ")).split(" | ")).toHaveLength(12)
  })
})
