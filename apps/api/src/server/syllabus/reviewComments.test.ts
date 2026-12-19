// @vitest-environment node
import { describe, expect, it } from "vitest"
import { sameAnswersText } from "./reviewComments"

const doc = (text: string, attrs?: Record<string, unknown>, marks?: unknown[]) => ({ type: "doc", content: [{ type: "paragraph", ...(attrs ? { attrs } : {}), content: [{ type: "text", text, ...(marks ? { marks } : {}) }] }] })
const table = (rows: Record<string, string>[]) => ({ type: "doc", content: [{ type: "response", attrs: { kind: "table", value: { fila: rows } } }] })
const sent = (fields: Record<string, unknown>) => ({ sections: [{ key: "s", fields: Object.entries(fields).map(([key, document]) => ({ key, document })) }] })

describe("sameAnswersText", () => {
  it("cuenta como sin cambios el mismo texto aunque cambie el formato (alineación, negrita)", () => {
    const now = { objetivo: doc("Aplicar la calidad", undefined, [{ type: "bold" }]) }
    expect(sameAnswersText(sent({ objetivo: doc("Aplicar la calidad", { textAlign: "left" }) }), (key) => now[key as keyof typeof now])).toBe(true)
  })

  it("cuenta como cambio cualquier palabra distinta, también dentro de una tabla", () => {
    expect(sameAnswersText(sent({ objetivo: doc("Aplicar la calidad") }), () => doc("Diseñar la calidad"))).toBe(false)
    expect(sameAnswersText(sent({ libros: table([{ autor: "Sommerville" }]) }), () => table([{ autor: "Pressman" }]))).toBe(false)
    expect(sameAnswersText(sent({ libros: table([{ autor: "Sommerville" }]) }), () => table([{ autor: "Sommerville" }]))).toBe(true)
  })

  it("no tiene en cuenta los campos que ya no existen en la plantilla", () => {
    expect(sameAnswersText(sent({ viejo: doc("Algo") }), () => undefined)).toBe(true)
  })
})
