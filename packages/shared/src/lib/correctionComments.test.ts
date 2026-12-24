import { describe, expect, it } from "vitest"
import { JUSTIFICATION_MAX } from "../schemas/syllabus"
import { correctionCommentPlace, correctionCommentsText, correctionNote, quoteWithin } from "./correctionComments"

describe("correction comments", () => {
  const comment = { section_key: "objetivos", field_key: "objetivos_especificos", label: "Objetivos específicos", part: "Objetivo 2", quote: null, text: "Use un verbo medible." }

  it("names the place with its part and writes one line per comment", () => {
    expect(correctionCommentPlace(comment)).toBe("Objetivos específicos › Objetivo 2")
    expect(correctionCommentPlace({ ...comment, part: null })).toBe("Objetivos específicos")
    expect(correctionCommentsText([comment, { ...comment, part: null, text: "Otro." }])).toBe("Objetivos específicos › Objetivo 2: Use un verbo medible.\nObjetivos específicos: Otro.")
  })

  it("keeps the built text within the note limit", () => {
    const text = correctionCommentsText(Array.from({ length: 50 }, () => ({ ...comment, text: "x".repeat(2000) })))

    expect(text).toHaveLength(JUSTIFICATION_MAX)
    expect(text.endsWith("…")).toBe(true)
    expect(text.startsWith("Objetivos específicos › Objetivo 2: xxx")).toBe(true)
  })

  it("tells a general note from the text built with the comments", () => {
    const second = { ...comment, part: null, text: "Otro." }

    expect(correctionNote(correctionCommentsText([comment, second]), [comment, second])).toBeNull()
    expect(correctionNote("Revise la ortografía.", [comment])).toBe("Revise la ortografía.")
    expect(correctionNote("Básica, libro 1: falta el ISBN", [])).toBe("Básica, libro 1: falta el ISBN")
  })

  it("finds a quote regardless of spaces and line breaks", () => {
    expect(quoteWithin("Analizar los datos del curso", "los\n datos")).toBe(true)
    expect(quoteWithin("Analizar los datos", "otro texto")).toBe(false)
  })
})
