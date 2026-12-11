import { describe, expect, it } from "vitest"
import type { DocumentNode } from "./templateDocument"
import { templateFormSchema, type FormQuestion } from "../schemas/templateForm"
import { answerDocument, answerDocuments, answerOf, documentQuestion, questionDocument } from "./formDocuments"

const base = { nombre: "Pregunta", obligatoria: true, ia_puede_leer: false }
const question = (clave: string, rest: Record<string, unknown>): FormQuestion => ({ ...base, clave, ...rest }) as FormQuestion

const COLORS = [
  { const: "o1", title: "Rojo" },
  { const: "o2", title: "Verde" },
  { const: "o3", title: "Azul" },
]

const response = (attrs: Record<string, unknown>): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { options: [], ...attrs } }] }] })
const paragraph = (text: string): DocumentNode => ({ type: "paragraph", content: [{ type: "text", text }] })

describe("answerOf", () => {
  it("takes the text of a short answer", () => {
    expect(answerOf(question("tema", { tipo: "corta" }), response({ kind: "texto", singleLine: true, value: "Redes" }))).toBe("Redes")
  })

  it("turns the text of a paragraph space into a document, one paragraph per line", () => {
    expect(answerOf(question("resumen", { tipo: "parrafo" }), response({ kind: "texto", value: "Uno\n\nDos" }))).toEqual({
      type: "doc",
      content: [paragraph("Uno"), { type: "paragraph" }, paragraph("Dos")],
    })
  })

  it("takes the whole written document of a paragraph, also when it was saved with empty attributes as a list", () => {
    const written = { type: "doc", attrs: { ownText: true }, content: [{ type: "paragraph", attrs: [], content: [{ type: "text", text: "Escrito", marks: [{ type: "bold", attrs: [] }] }] }] }

    expect(answerOf(question("resumen", { tipo: "parrafo" }), written as unknown as DocumentNode)).toEqual({
      type: "doc",
      attrs: { ownText: true },
      content: [{ type: "paragraph", content: [{ type: "text", text: "Escrito", marks: [{ type: "bold" }] }] }],
    })
  })

  it("maps the chosen option of «Elegir una», as a list or a dropdown, to its title", () => {
    const value = response({ kind: "una", options: COLORS, value: "o2" })

    expect(answerOf(question("color", { tipo: "opciones", ajustes: { opciones: ["Rojo", "Verde", "Azul"] } }), value)).toBe("Verde")
    expect(answerOf(question("color", { tipo: "desplegable", ajustes: { opciones: ["Rojo", "Verde", "Azul"] } }), value)).toBe("Verde")
  })

  it("maps every chosen option of «Elegir varias» to its title", () => {
    const value = response({ kind: "varias", options: COLORS, value: ["o3", "o1"] })

    expect(answerOf(question("colores", { tipo: "casillas", ajustes: { opciones: ["Rojo", "Verde", "Azul"] } }), value)).toEqual(["Azul", "Rojo"])
  })

  it("takes a number, also when it was saved as text", () => {
    const numero = question("horas", { tipo: "numero" })
    const decimal = question("horas", { tipo: "numero", ajustes: { decimales: true } })

    expect(answerOf(decimal, response({ kind: "numero", value: 48.5, decimals: true }))).toBe(48.5)
    expect(answerOf(numero, response({ kind: "numero", value: 48 }))).toBe(48)
    expect(answerOf(numero, response({ kind: "numero", value: "64" }))).toBe(64)
  })

  it("takes the point of a linear scale, a date and a time", () => {
    expect(answerOf(question("nivel", { tipo: "escala", ajustes: { desde: 1, hasta: 5 } }), response({ kind: "escala", value: 4 }))).toBe(4)
    expect(answerOf(question("inicio", { tipo: "fecha" }), response({ kind: "fecha", value: "2027-03-01" }))).toBe("2027-03-01")
    expect(answerOf(question("hora", { tipo: "hora" }), response({ kind: "hora", value: "07:30" }))).toBe("07:30")
  })

  it("takes the cells of a table", () => {
    const cuadricula = { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", options: [], value: "", id: "tema" } }] }] }] }] }
    const tabla = question("temas", { tipo: "tabla", ajustes: { cuadricula } })

    expect(answerOf(tabla, response({ kind: "tabla", table: cuadricula, value: { tema: "Límites" } }))).toEqual({ tema: "Límites" })
    expect(answerOf(tabla, response({ kind: "tabla", table: cuadricula, value: {} }))).toBeUndefined()
    expect(answerOf(tabla, response({ kind: "texto", value: "Límites" }))).toBeUndefined()
  })

  it("takes each text of «Varias respuestas»", () => {
    expect(answerOf(question("temas", { tipo: "lista" }), response({ kind: "lista", value: ["Uno", "Dos"] }))).toEqual(["Uno", "Dos"])
    expect(answerOf(question("temas", { tipo: "lista" }), response({ kind: "lista", value: [] }))).toBeUndefined()
  })

  it("takes nothing from a missing value, an empty answer or a blank paragraph", () => {
    expect(answerOf(question("tema", { tipo: "corta" }), null)).toBeUndefined()
    expect(answerOf(question("tema", { tipo: "corta" }), response({ kind: "texto", value: "  " }))).toBeUndefined()
    expect(answerOf(question("colores", { tipo: "casillas", ajustes: { opciones: ["Rojo"] } }), response({ kind: "varias", options: COLORS, value: [] }))).toBeUndefined()
    expect(answerOf(question("resumen", { tipo: "parrafo" }), { type: "doc", content: [{ type: "paragraph" }, paragraph("   ")] })).toBeUndefined()
  })

  it("takes nothing when the value is not a single response", () => {
    const two = { type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", value: "A" } }, { type: "response", attrs: { kind: "texto", value: "B" } }] }] }

    expect(answerOf(question("tema", { tipo: "corta" }), two)).toBeUndefined()
    expect(answerOf(question("tema", { tipo: "corta" }), { type: "doc", content: [paragraph("Texto suelto")] })).toBeUndefined()
  })

  it("takes nothing when the old option is unknown or its title is not in the form", () => {
    const opciones = question("color", { tipo: "opciones", ajustes: { opciones: ["Rojo", "Azul"] } })

    expect(answerOf(opciones, response({ kind: "una", options: COLORS, value: "o9" }))).toBeUndefined()
    expect(answerOf(opciones, response({ kind: "una", options: COLORS, value: "o2" }))).toBeUndefined()
  })

  it("takes nothing that the answer of the question would reject", () => {
    expect(answerOf(question("nivel", { tipo: "escala", ajustes: { desde: 1, hasta: 5 } }), response({ kind: "escala", value: 9 }))).toBeUndefined()
    expect(answerOf(question("inicio", { tipo: "fecha" }), response({ kind: "fecha", value: "2027-02-30" }))).toBeUndefined()
    expect(answerOf(question("hora", { tipo: "hora" }), response({ kind: "hora", value: "25:00" }))).toBeUndefined()
    expect(answerOf(question("horas", { tipo: "numero" }), response({ kind: "numero", value: "muchas" }))).toBeUndefined()
  })

  it("takes nothing for lists, tables or any other type", () => {
    const text = response({ kind: "texto", value: "Algo" })

    expect(answerOf(question("temas", { tipo: "lista" }), text)).toBeUndefined()
    expect(answerOf(question("tabla", { tipo: "tabla", ajustes: { columnas: [{ clave: "a", nombre: "A", obligatoria: false, tipo: "corta" }] } }), text)).toBeUndefined()
    expect(answerOf(question("otro", { tipo: "firma" }), text)).toBeUndefined()
  })
})

const inline = (attrs: Record<string, unknown>): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: attrs as never }] }] })
const grid: DocumentNode = {
  type: "table",
  content: [{ type: "tableRow", content: [
    { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "Tema" }] }] },
    { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", options: [], value: "", id: "tema_1" } }] }] },
  ] }],
}
const titled = (...titles: string[]) => titles.map((title) => ({ const: title, title }))

const BLANK_DOCUMENTS: Array<[string, Record<string, unknown>, DocumentNode]> = [
  ["corta", { tipo: "corta" }, inline({ kind: "texto", options: [], value: "", singleLine: true })],
  ["parrafo", { tipo: "parrafo" }, { type: "doc", content: [{ type: "paragraph" }] }],
  ["lista", { tipo: "lista", ajustes: { minimo: 2, maximo: 4 } }, inline({ kind: "lista", options: [], value: [], minEntries: 2, maxEntries: 4 })],
  ["opciones", { tipo: "opciones", ajustes: { opciones: ["Rojo", "Verde claro"] } }, inline({ kind: "una", options: titled("Rojo", "Verde claro"), value: null, id: "pregunta" })],
  ["desplegable", { tipo: "desplegable", ajustes: { opciones: ["Rojo"] } }, inline({ kind: "una", options: titled("Rojo"), value: null, display: "desplegable", id: "pregunta" })],
  ["casillas", { tipo: "casillas", ajustes: { opciones: ["Rojo", "Azul"] } }, inline({ kind: "varias", options: titled("Rojo", "Azul"), value: [], id: "pregunta" })],
  ["numero", { tipo: "numero", ajustes: { decimales: true } }, inline({ kind: "numero", options: [], value: null, decimals: true })],
  ["escala", { tipo: "escala", ajustes: { desde: 0, hasta: 10, etiqueta_desde: "Nada", etiqueta_hasta: "Mucho" } }, inline({ kind: "escala", options: [], value: null, scaleMin: 0, scaleMax: 10, minLabel: "Nada", maxLabel: "Mucho" })],
  ["fecha", { tipo: "fecha" }, inline({ kind: "fecha", options: [], value: "" })],
  ["hora", { tipo: "hora" }, inline({ kind: "hora", options: [], value: "" })],
  ["tabla", { tipo: "tabla", ajustes: { cuadricula: grid } }, inline({ kind: "tabla", options: [], value: {}, table: grid })],
]

describe("questionDocument", () => {
  it.each(BLANK_DOCUMENTS)("draws a question of type «%s» as the builder does", (_tipo, rest, expected) => {
    expect(questionDocument(question("pregunta", rest))).toEqual(expected)
  })

  it("marks an optional question, and an optional paragraph is a text space with format", () => {
    expect(questionDocument(question("tema", { tipo: "corta", obligatoria: false }))).toEqual(inline({ kind: "texto", options: [], value: "", singleLine: true, required: false }))
    expect(questionDocument(question("resumen", { tipo: "parrafo", obligatoria: false }))).toEqual(inline({ kind: "texto", options: [], value: "", required: false, format: true }))
  })
})

const ANSWERS: Array<[string, Record<string, unknown>, unknown]> = [
  ["corta", { tipo: "corta" }, "Redes"],
  ["parrafo", { tipo: "parrafo" }, { type: "doc", content: [paragraph("Un curso")] }],
  ["parrafo opcional", { tipo: "parrafo", obligatoria: false }, { type: "doc", content: [paragraph("Un curso")] }],
  ["lista", { tipo: "lista" }, ["Uno", "Dos"]],
  ["opciones", { tipo: "opciones", ajustes: { opciones: ["Rojo", "Verde claro"] } }, "Verde claro"],
  ["desplegable", { tipo: "desplegable", ajustes: { opciones: ["Rojo", "Verde claro"] } }, "Rojo"],
  ["casillas", { tipo: "casillas", ajustes: { opciones: ["Rojo", "Azul"] } }, ["Azul"]],
  ["numero", { tipo: "numero", ajustes: { decimales: true } }, 4.5],
  ["escala", { tipo: "escala", ajustes: { desde: 0, hasta: 5 } }, 0],
  ["fecha", { tipo: "fecha" }, "2027-03-01"],
  ["hora", { tipo: "hora" }, "07:30"],
  ["tabla", { tipo: "tabla", ajustes: { cuadricula: grid } }, { tema_1: "Límites" }],
]

describe("answerDocument", () => {
  it.each(ANSWERS)("puts the answer of «%s» in the document and takes it back as it was", (_tipo, rest, answer) => {
    const asked = question("pregunta", rest)

    expect(answerOf(asked, answerDocument(asked, answer))).toEqual(answer)
  })

  it("keeps the document of a paragraph as it was written", () => {
    const written = { type: "doc", content: [paragraph("Un curso"), { type: "bulletList", content: [{ type: "listItem", content: [paragraph("Uno")] }] }] }

    expect(answerDocument(question("resumen", { tipo: "parrafo" }), written)).toBe(written)
  })

  it.each([null, undefined, ""])("is the blank question without an answer (%s)", (answer) => {
    const asked = question("tema", { tipo: "corta" })

    expect(answerDocument(asked, answer)).toEqual(questionDocument(asked))
  })
})

describe("answerDocuments", () => {
  const form = templateFormSchema.parse({
    secciones: [{ clave: "datos", titulo: "Datos", preguntas: [question("tema", { tipo: "corta" }), question("color", { tipo: "opciones", ajustes: { opciones: ["Rojo"] } }), question("resumen", { tipo: "parrafo" })] }],
  })

  it("holds one document for each answer the form accepts", () => {
    const documents = answerDocuments(form, { tema: "Redes", color: "Verde", resumen: null, retirada: "Algo" })

    expect([...documents.keys()]).toEqual(["tema"])
    expect(documents.get("tema")).toEqual(inline({ kind: "texto", options: [], value: "Redes", singleLine: true }))
  })

  it("starts a paragraph with its initial text until the teacher writes another one", () => {
    const written = (text: string): DocumentNode => ({ type: "doc", content: [paragraph(text)] })
    const started = (texto_inicial: DocumentNode, obligatoria = true) =>
      templateFormSchema.parse({ secciones: [{ clave: "etica", titulo: "Ética", preguntas: [question("conducta", { tipo: "parrafo", obligatoria, ajustes: { texto_inicial } })] }] })
    const official = written("Se aplicará el código de ética")

    expect(answerDocuments(started(official), {}).get("conducta")).toEqual(official)
    expect(answerDocuments(started(official, false), {}).get("conducta")).toEqual(official)
    expect(answerDocuments(started(official), { conducta: written("Lo cambió el docente") }).get("conducta")).toEqual(written("Lo cambió el docente"))
    expect(answerDocuments(started(official), { conducta: written("  ") }).get("conducta")).toEqual(official)
    expect([...answerDocuments(started({ type: "doc", content: [{ type: "paragraph" }] }), {})]).toEqual([])
  })
})

const QUESTIONS = [...BLANK_DOCUMENTS.map(([, rest]) => rest), { tipo: "parrafo", obligatoria: false }, { tipo: "opciones", obligatoria: false, ajustes: { opciones: ["Rojo"] } }]

describe("documentQuestion", () => {
  it.each(QUESTIONS)("reads back the question $tipo", (rest) => {
    const asked = question("pregunta", rest)

    expect(documentQuestion("pregunta", "Pregunta", questionDocument(asked))).toMatchObject(asked)
  })

  it("is not a question when the document has text, two spaces or an old table", () => {
    expect(documentQuestion("a", "A", { type: "doc", content: [paragraph("Texto fijo")] })).toBeNull()
    expect(documentQuestion("a", "A", { type: "doc", content: [{ type: "paragraph", content: [...response({ kind: "fecha" }).content![0]!.content!, ...response({ kind: "fecha" }).content![0]!.content!] }] })).toBeNull()
    expect(documentQuestion("a", "A", { type: "doc", content: [{ type: "documentBlock", attrs: { kind: "unidades" } }] })).toBeNull()
  })
})
