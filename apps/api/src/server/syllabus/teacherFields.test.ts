import { describe, expect, it } from "vitest"
import { documentText } from "./teacherFields"

const EMPTY = { type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "left" } }] }

function paragraphs(...lines: string[]) {
  return { type: "doc", content: lines.map((line) => (line === "" ? { type: "paragraph" } : { type: "paragraph", content: [{ type: "text", text: line }] })) }
}

describe("the text of a teacher field", () => {
  it("is what the document says, or nothing", () => {
    expect(documentText(paragraphs("Ingeniera en Sistemas", "", "Magíster en Redes"))).toBe("Ingeniera en Sistemas\n\nMagíster en Redes")
    expect(documentText({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "una", options: [{ const: "Laguacoto", title: "Laguacoto" }], value: "Laguacoto" } }] }] })).toBe("Laguacoto")
    expect(documentText(EMPTY)).toBe("")
    expect(documentText(null)).toBe("")
  })
})
