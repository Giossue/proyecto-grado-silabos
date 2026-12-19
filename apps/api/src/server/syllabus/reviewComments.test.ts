// @vitest-environment node
import { describe, expect, it } from "vitest"
import { withChanges } from "./reviewComments"

const comment = { section_key: "objetivos", field_key: "objetivo_general", label: "Objetivo General", part: null, quote: null, text: "Use un verbo medible" }
const paragraph = (text: string, attrs?: Record<string, unknown>) => ({ type: "doc", content: [{ type: "paragraph", ...(attrs ? { attrs } : {}), content: [{ type: "text", text }] }] })
const changed = (before: unknown, now: unknown) => withChanges([comment], new Map([["objetivos.objetivo_general", before]]), () => now)[0]!.changed

describe("withChanges", () => {
  it("no marca «Cambiado» si solo cambia la alineación a la izquierda, que se ve igual", () => {
    expect(changed(paragraph("Aplicar la calidad", { textAlign: "left" }), paragraph("Aplicar la calidad"))).toBe(false)
    expect(changed(paragraph("Aplicar la calidad", { textAlign: null }), paragraph("Aplicar la calidad"))).toBe(false)
  })

  it("marca «Cambiado» cuando cambia el texto o una alineación que se ve", () => {
    expect(changed(paragraph("Aplicar la calidad"), paragraph("Diseñar la calidad"))).toBe(true)
    expect(changed(paragraph("Aplicar la calidad"), paragraph("Aplicar la calidad", { textAlign: "center" }))).toBe(true)
  })
})
