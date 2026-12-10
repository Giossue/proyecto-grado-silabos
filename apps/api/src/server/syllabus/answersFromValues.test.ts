// @vitest-environment node
import { describe, expect, it } from "vitest"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import type { FormQuestion } from "@silabos/shared/schemas/templateForm"
import { answerFromValue } from "./answersFromValues"

const base = { nombre: "Pregunta", obligatoria: true, ia_puede_leer: false }
const question = (clave: string, rest: Record<string, unknown>): FormQuestion => ({ ...base, clave, ...rest }) as FormQuestion

const COLORS = [
  { const: "o1", title: "Rojo" },
  { const: "o2", title: "Verde" },
  { const: "o3", title: "Azul" },
]

const response = (attrs: Record<string, unknown>): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { options: [], ...attrs } }] }] })
const paragraph = (text: string): DocumentNode => ({ type: "paragraph", content: [{ type: "text", text }] })

describe("answerFromValue", () => {
  it("takes the text of a short answer", () => {
    expect(answerFromValue(question("tema", { tipo: "corta" }), response({ kind: "texto", singleLine: true, value: "Redes" }))).toBe("Redes")
  })

  it("turns the text of a paragraph space into a document, one paragraph per line", () => {
    expect(answerFromValue(question("resumen", { tipo: "parrafo" }), response({ kind: "texto", value: "Uno\n\nDos" }))).toEqual({
      type: "doc",
      content: [paragraph("Uno"), { type: "paragraph" }, paragraph("Dos")],
    })
  })

  it("takes the whole written document of a paragraph, also when it was saved with empty attributes as a list", () => {
    const written = { type: "doc", attrs: { ownText: true }, content: [{ type: "paragraph", attrs: [], content: [{ type: "text", text: "Escrito", marks: [{ type: "bold", attrs: [] }] }] }] }

    expect(answerFromValue(question("resumen", { tipo: "parrafo" }), written as unknown as DocumentNode)).toEqual({
      type: "doc",
      attrs: { ownText: true },
      content: [{ type: "paragraph", content: [{ type: "text", text: "Escrito", marks: [{ type: "bold" }] }] }],
    })
  })

  it("maps the chosen option of «Elegir una», as a list or a dropdown, to its title", () => {
    const value = response({ kind: "una", options: COLORS, value: "o2" })

    expect(answerFromValue(question("color", { tipo: "opciones", ajustes: { opciones: ["Rojo", "Verde", "Azul"] } }), value)).toBe("Verde")
    expect(answerFromValue(question("color", { tipo: "desplegable", ajustes: { opciones: ["Rojo", "Verde", "Azul"] } }), value)).toBe("Verde")
  })

  it("maps every chosen option of «Elegir varias» to its title", () => {
    const value = response({ kind: "varias", options: COLORS, value: ["o3", "o1"] })

    expect(answerFromValue(question("colores", { tipo: "casillas", ajustes: { opciones: ["Rojo", "Verde", "Azul"] } }), value)).toEqual(["Azul", "Rojo"])
  })

  it("takes a number, also when it was saved as text", () => {
    const numero = question("horas", { tipo: "numero" })
    const decimal = question("horas", { tipo: "numero", ajustes: { decimales: true } })

    expect(answerFromValue(decimal, response({ kind: "numero", value: 48.5, decimals: true }))).toBe(48.5)
    expect(answerFromValue(numero, response({ kind: "numero", value: 48 }))).toBe(48)
    expect(answerFromValue(numero, response({ kind: "numero", value: "64" }))).toBe(64)
  })

  it("takes the point of a linear scale, a date and a time", () => {
    expect(answerFromValue(question("nivel", { tipo: "escala", ajustes: { desde: 1, hasta: 5 } }), response({ kind: "escala", value: 4 }))).toBe(4)
    expect(answerFromValue(question("inicio", { tipo: "fecha" }), response({ kind: "fecha", value: "2027-03-01" }))).toBe("2027-03-01")
    expect(answerFromValue(question("hora", { tipo: "hora" }), response({ kind: "hora", value: "07:30" }))).toBe("07:30")
  })

  it("takes the cells of a table", () => {
    const cuadricula = { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", options: [], value: "", id: "tema" } }] }] }] }] }
    const tabla = question("temas", { tipo: "tabla", ajustes: { cuadricula } })

    expect(answerFromValue(tabla, response({ kind: "tabla", table: cuadricula, value: { tema: "Límites" } }))).toEqual({ tema: "Límites" })
    expect(answerFromValue(tabla, response({ kind: "tabla", table: cuadricula, value: {} }))).toBeUndefined()
    expect(answerFromValue(tabla, response({ kind: "texto", value: "Límites" }))).toBeUndefined()
  })

  it("takes each text of «Varias respuestas»", () => {
    expect(answerFromValue(question("temas", { tipo: "lista" }), response({ kind: "lista", value: ["Uno", "Dos"] }))).toEqual(["Uno", "Dos"])
    expect(answerFromValue(question("temas", { tipo: "lista" }), response({ kind: "lista", value: [] }))).toBeUndefined()
  })

  it("takes nothing from a missing value, an empty answer or a blank paragraph", () => {
    expect(answerFromValue(question("tema", { tipo: "corta" }), null)).toBeUndefined()
    expect(answerFromValue(question("tema", { tipo: "corta" }), response({ kind: "texto", value: "  " }))).toBeUndefined()
    expect(answerFromValue(question("colores", { tipo: "casillas", ajustes: { opciones: ["Rojo"] } }), response({ kind: "varias", options: COLORS, value: [] }))).toBeUndefined()
    expect(answerFromValue(question("resumen", { tipo: "parrafo" }), { type: "doc", content: [{ type: "paragraph" }, paragraph("   ")] })).toBeUndefined()
  })

  it("takes nothing when the value is not a single response", () => {
    const two = { type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", value: "A" } }, { type: "response", attrs: { kind: "texto", value: "B" } }] }] }

    expect(answerFromValue(question("tema", { tipo: "corta" }), two)).toBeUndefined()
    expect(answerFromValue(question("tema", { tipo: "corta" }), { type: "doc", content: [paragraph("Texto suelto")] })).toBeUndefined()
  })

  it("takes nothing when the old option is unknown or its title is not in the form", () => {
    const opciones = question("color", { tipo: "opciones", ajustes: { opciones: ["Rojo", "Azul"] } })

    expect(answerFromValue(opciones, response({ kind: "una", options: COLORS, value: "o9" }))).toBeUndefined()
    expect(answerFromValue(opciones, response({ kind: "una", options: COLORS, value: "o2" }))).toBeUndefined()
  })

  it("takes nothing that the answer of the question would reject", () => {
    expect(answerFromValue(question("nivel", { tipo: "escala", ajustes: { desde: 1, hasta: 5 } }), response({ kind: "escala", value: 9 }))).toBeUndefined()
    expect(answerFromValue(question("inicio", { tipo: "fecha" }), response({ kind: "fecha", value: "2027-02-30" }))).toBeUndefined()
    expect(answerFromValue(question("hora", { tipo: "hora" }), response({ kind: "hora", value: "25:00" }))).toBeUndefined()
    expect(answerFromValue(question("horas", { tipo: "numero" }), response({ kind: "numero", value: "muchas" }))).toBeUndefined()
  })

  it("takes nothing for lists, tables or any other type", () => {
    const text = response({ kind: "texto", value: "Algo" })

    expect(answerFromValue(question("temas", { tipo: "lista" }), text)).toBeUndefined()
    expect(answerFromValue(question("tabla", { tipo: "tabla", ajustes: { columnas: [{ clave: "a", nombre: "A", obligatoria: false, tipo: "corta" }] } }), text)).toBeUndefined()
    expect(answerFromValue(question("otro", { tipo: "firma" }), text)).toBeUndefined()
  })
})
