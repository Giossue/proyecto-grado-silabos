// @vitest-environment node
import { describe, expect, it } from "vitest"
import { officialDefinition } from "./officialTemplate"
import type { PhpRecord } from "./phpValues"
import { decodeContent, encodeElements, notationNames } from "./templateNotation"
import { assertAnswerLimits, asksForAnswer, normalizeFieldDocument, pendingResponses, resolveDocument, TemplateValidationError } from "./templateRuntime"
import { openShape } from "./teacherText"

const definition = officialDefinition()
const space = (attrs: PhpRecord): PhpRecord => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { options: [], ...attrs } }] }] })
const lineOf = (...pieces: PhpRecord[]): PhpRecord => ({ type: "doc", content: [{ type: "paragraph", content: pieces }] })
const answerOf = (document: PhpRecord) => ((document.content as PhpRecord[])[0].content as PhpRecord[])[0].attrs as PhpRecord
const normalized = (attrs: PhpRecord) => answerOf(normalizeFieldDocument(space(attrs), definition))

function refusal(work: () => unknown): string[] {
  try {
    work()
  } catch (error) {
    if (error instanceof TemplateValidationError) return Object.values(error.errors).flat()
    throw error
  }
  return []
}

describe("the server reads a linear scale, a date and a time as response kinds", () => {
  it("keeps the settings of a scale that differ from 1 to 5 without labels", () => {
    expect(normalized({ kind: "escala", value: null })).toEqual({ kind: "escala", options: [], value: null })
    expect(normalized({ kind: "escala", value: null, scaleMin: 1, scaleMax: 5, minLabel: "", maxLabel: "" })).toEqual({ kind: "escala", options: [], value: null })
    expect(normalized({ kind: "escala", value: null, scaleMin: 0, scaleMax: 10, minLabel: "  Nada  ", maxLabel: "Mucho" })).toEqual({
      kind: "escala",
      options: [],
      value: null,
      scaleMin: 0,
      scaleMax: 10,
      minLabel: "Nada",
      maxLabel: "Mucho",
    })
    expect(normalized({ kind: "fecha", value: "" })).toEqual({ kind: "fecha", options: [], value: "" })
    expect(normalized({ kind: "hora", value: null, required: false })).toEqual({ kind: "hora", options: [], value: "", required: false })
  })

  it("refuses a scale that starts past 1, ends below 2 or above 10, or has a long label, and scale settings on a date", () => {
    expect(refusal(() => normalized({ kind: "escala", value: null, scaleMin: 2 }))).toEqual(["La escala empieza en 0 o en 1."])
    expect(refusal(() => normalized({ kind: "escala", value: null, scaleMax: 1 }))).toEqual(["La escala termina en un número del 2 al 10."])
    expect(refusal(() => normalized({ kind: "escala", value: null, scaleMax: 11 }))).toEqual(["La escala termina en un número del 2 al 10."])
    expect(refusal(() => normalized({ kind: "escala", value: null, minLabel: "x".repeat(41) }))).toEqual(["Escriba cada etiqueta de la escala con hasta 40 caracteres."])
    expect(refusal(() => normalized({ kind: "fecha", value: "", scaleMax: 7 }))).toEqual(["Una respuesta de fecha no lleva esa opción."])
    expect(refusal(() => normalized({ kind: "hora", value: "", options: [{ const: "o1", title: "Mañana" }] }))).toEqual(["Una respuesta de hora no lleva opciones."])
  })

  it("keeps a valid answer and refuses a date that does not exist, a time out of 24 hours and a number out of the scale", () => {
    expect(normalized({ kind: "fecha", value: "2026-12-09" }).value).toBe("2026-12-09")
    expect(normalized({ kind: "hora", value: "07:45" }).value).toBe("07:45")
    expect(normalized({ kind: "escala", value: 0, scaleMin: 0 }).value).toBe(0)
    expect(refusal(() => normalized({ kind: "fecha", value: "2026-02-30" }))).toEqual(["Elija una fecha válida en el calendario."])
    expect(refusal(() => normalized({ kind: "hora", value: "25:00" }))).toEqual(["Escriba una hora válida, de 00:00 a 23:59."])
    expect(refusal(() => normalized({ kind: "escala", value: 6 }))).toEqual(["Elija un número de la escala, de 1 a 5."])
    expect(refusal(() => normalized({ kind: "escala", value: "3" }))).toEqual(["Elija un número de la escala, de 1 a 5."])
  })

  it("counts an empty date, time or scale as unanswered, and asks for it only when it is required", () => {
    for (const [kind, empty] of [["fecha", ""], ["hora", ""], ["escala", null]] as const) {
      expect(asksForAnswer(normalizeFieldDocument(space({ kind, value: empty }), definition))).toBe(true)
      expect(asksForAnswer(normalizeFieldDocument(space({ kind, value: empty, required: false }), definition))).toBe(false)
      expect(pendingResponses(space({ kind, value: empty }))).toEqual({ unanswered: 1, without_options: 0 })
    }
    expect(asksForAnswer(normalizeFieldDocument(space({ kind: "fecha", value: "2026-12-09" }), definition))).toBe(false)
    expect(pendingResponses(space({ kind: "escala", value: 3 }))).toEqual({ unanswered: 0, without_options: 0 })
  })

  it("prints the date as dd-mm-aaaa, the time and the number, and nothing for a blank answer", () => {
    const document = lineOf(
      { type: "text", text: "Inicio: " },
      { type: "response", attrs: { kind: "fecha", options: [], value: "2026-12-09" } },
      { type: "text", text: " a las " },
      { type: "response", attrs: { kind: "hora", options: [], value: "14:30" } },
      { type: "text", text: ", nivel " },
      { type: "response", attrs: { kind: "escala", options: [], value: 4 } },
      { type: "text", text: ", fin " },
      { type: "response", attrs: { kind: "fecha", options: [], value: "" } },
    )
    const resolved = resolveDocument(normalizeFieldDocument(document, definition), {}, definition)
    const texts = ((resolved.content as PhpRecord[])[0].content as PhpRecord[]).map((node) => node.text)
    expect(texts.join("")).toBe("Inicio: 09-12-2026 a las 14:30, nivel 4, fin ")
  })

  it("leaves texts and choices as they were", () => {
    const options = [{ const: "o1", title: "Aula" }]
    expect(normalized({ kind: "texto", value: " Escrito " })).toEqual({ kind: "texto", options: [], value: "Escrito" })
    expect(normalized({ kind: "una", options, value: "o1", display: "desplegable" })).toEqual({ kind: "una", options, value: "o1", display: "desplegable" })
    expect(normalized({ kind: "varias", options, value: ["o1"], minChoices: 1 })).toEqual({ kind: "varias", options, value: ["o1"], minChoices: 1 })
    expect(refusal(() => normalized({ kind: "archivo", value: "" }))).toEqual(["Elija un tipo de respuesta: Texto, Elegir una, Elegir varias, Escala lineal, Fecha, Hora, Número, Varias respuestas o Tabla."])
  })
})

describe("the server reads a short answer and a number as response kinds", () => {
  it("keeps «una sola línea» on a text only when it is on, and refuses it elsewhere or when it is not yes or no", () => {
    expect(normalized({ kind: "texto", value: "", singleLine: true })).toEqual({ kind: "texto", options: [], value: "", singleLine: true })
    expect(normalized({ kind: "texto", value: "", singleLine: false })).toEqual({ kind: "texto", options: [], value: "" })
    expect(refusal(() => normalized({ kind: "texto", value: "", singleLine: "sí" }))).toEqual(["Indique si la respuesta va en una sola línea."])
    expect(refusal(() => normalized({ kind: "fecha", value: "", singleLine: true }))).toEqual(["Una respuesta de fecha no lleva esa opción."])
  })

  it("never opens a lone short answer as a whole text with the ribbon, as it does a lone paragraph", () => {
    const short = space({ kind: "texto", value: "", singleLine: true })
    expect(openShape(short)).toBe(short)
    expect(openShape(space({ kind: "texto", value: "" }))).toEqual({ type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "left" } }] })
  })

  it("loads a short answer with line breaks written before, which only saving and sending refuse", () => {
    expect(normalized({ kind: "texto", value: "Uno\nDos", singleLine: true }).value).toBe("Uno\nDos")
  })

  it("keeps a number and «Con decimales», and refuses a decimal without it, a number past the rule and a text", () => {
    expect(normalized({ kind: "numero", value: null })).toEqual({ kind: "numero", options: [], value: null })
    expect(normalized({ kind: "numero", value: "", decimals: false })).toEqual({ kind: "numero", options: [], value: null })
    expect(normalized({ kind: "numero", value: 12.5, decimals: true })).toEqual({ kind: "numero", options: [], value: 12.5, decimals: true })
    expect(normalized({ kind: "numero", value: 0 }).value).toBe(0)
    expect(normalized({ kind: "numero", value: 2026 }).value).toBe(2026)
    expect(refusal(() => normalized({ kind: "numero", value: null, decimals: "sí" }))).toEqual(["Indique si el número lleva decimales."])
    expect(refusal(() => normalized({ kind: "numero", value: 12.5 }))).toEqual(["Escriba un número entero desde 0."])
    expect(refusal(() => normalized({ kind: "numero", value: 1.234, decimals: true }))).toEqual(["Escriba un número desde 0, con hasta 2 decimales."])
    expect(refusal(() => normalized({ kind: "numero", value: "12" }))).toEqual(["Escriba un número entero desde 0."])
    expect(refusal(() => normalized({ kind: "numero", value: null, options: [{ const: "o1", title: "Uno" }] }))).toEqual(["Una respuesta de número no lleva opciones."])
  })

  it("counts an empty number as unanswered and asks for it only when it is required", () => {
    expect(asksForAnswer(normalizeFieldDocument(space({ kind: "numero", value: null }), definition))).toBe(true)
    expect(asksForAnswer(normalizeFieldDocument(space({ kind: "numero", value: null, required: false }), definition))).toBe(false)
    expect(pendingResponses(space({ kind: "numero", value: 4 }))).toEqual({ unanswered: 0, without_options: 0 })
  })

  it("prints the number with a decimal comma and the short answer as written", () => {
    const document = lineOf(
      { type: "text", text: "Horas: " },
      { type: "response", attrs: { kind: "numero", options: [], value: 12.5, decimals: true } },
      { type: "text", text: ", aula " },
      { type: "response", attrs: { kind: "texto", options: [], value: "Laboratorio 3", singleLine: true } },
    )
    const resolved = resolveDocument(normalizeFieldDocument(document, definition), {}, definition)
    const texts = ((resolved.content as PhpRecord[])[0].content as PhpRecord[]).map((node) => node.text)
    expect(texts.join("")).toBe("Horas: 12,5, aula Laboratorio 3")
  })
})

describe("the server reads «Varias respuestas» as a response kind", () => {
  it("keeps each written text once tidied, drops the blank ones, and starts with none", () => {
    expect(normalized({ kind: "lista", value: null })).toEqual({ kind: "lista", options: [], value: [] })
    expect(normalized({ kind: "lista", value: [" Diseñar  bases ", "", "Consultar"] })).toEqual({ kind: "lista", options: [], value: ["Diseñar bases", "Consultar"] })
    expect(normalized({ kind: "lista", value: ["Igual", "Igual"] }).value).toEqual(["Igual", "Igual"])
  })

  it("refuses a value that is not a list of texts, more than 100, and options", () => {
    const wrong = ["Escriba cada respuesta con hasta 3000 caracteres."]
    expect(refusal(() => normalized({ kind: "lista", value: "Diseñar" }))).toEqual(wrong)
    expect(refusal(() => normalized({ kind: "lista", value: [{ texto: "Diseñar" }] }))).toEqual(wrong)
    expect(refusal(() => normalized({ kind: "lista", value: Array.from({ length: 101 }, (_, index) => `Respuesta ${index}`) }))).toEqual(["Escriba como máximo 100 respuestas."])
    expect(refusal(() => assertAnswerLimits(space({ kind: "lista", value: ["x".repeat(3001)] })))).toEqual(wrong)
    expect(refusal(() => normalized({ kind: "lista", value: [], options: [{ const: "o1", title: "Uno" }] }))).toEqual(["Una respuesta de varias respuestas no lleva opciones."])
  })

  it("keeps how many to write, refuses a wrong number, and lets the teacher save before reaching the minimum", () => {
    expect(normalized({ kind: "lista", value: [], minEntries: 3, maxEntries: 5 })).toEqual({ kind: "lista", options: [], value: [], minEntries: 3, maxEntries: 5 })
    expect(refusal(() => normalized({ kind: "lista", value: [], minEntries: 0 }))).toEqual(["Cuántas respuestas escribir va de 1 a 100."])
    expect(refusal(() => normalized({ kind: "lista", value: [], minEntries: 5, maxEntries: 3 }))).toEqual(["El mínimo de respuestas no puede superar el máximo."])
    expect(refusal(() => normalized({ kind: "varias", value: [], options: [{ const: "o1", title: "Uno" }], minEntries: 1 }))).toEqual(["Una respuesta de elegir varias no lleva esa opción."])
    expect(refusal(() => assertAnswerLimits(space({ kind: "lista", value: ["Uno"], minEntries: 3 })))).toEqual([])
    expect(refusal(() => assertAnswerLimits(space({ kind: "lista", value: ["Uno", "Dos"], maxEntries: 1 })))).toEqual(["Escriba como máximo 1 respuesta."])
  })

  it("counts none as unanswered and prints each one on its own line", () => {
    expect(asksForAnswer(normalizeFieldDocument(space({ kind: "lista", value: [] }), definition))).toBe(true)
    expect(asksForAnswer(normalizeFieldDocument(space({ kind: "lista", value: [], required: false }), definition))).toBe(false)
    expect(pendingResponses(space({ kind: "lista", value: ["Uno"] }))).toEqual({ unanswered: 0, without_options: 0 })
    const resolved = resolveDocument(normalizeFieldDocument(space({ kind: "lista", value: ["Uno", "Dos"] }), definition), {}, definition)
    expect(((resolved.content as PhpRecord[])[0].content as PhpRecord[]).map((node) => node.text ?? "|")).toEqual(["Uno", "|", "Dos"])
  })

  it("is written in the template JSON with its own names, and read back the same", () => {
    const written = [{ tipo: "parrafo", contenido: [{ texto: "Temas: " }, { respuesta: "lista", obligatoria: false, min_respuestas: 3, max_respuestas: 5 }] }]
    const nodes = decodeContent(written, "contenido")
    const answer = ((nodes[0].content as PhpRecord[])[1] as PhpRecord).attrs as PhpRecord
    expect(answer).toEqual({ kind: "lista", required: false, minEntries: 3, maxEntries: 5 })
    expect(encodeElements(nodes, notationNames([]))).toEqual(written)
  })
})

describe("the options of a response", () => {
  it("may be named by their own text, and by nothing else that is not a key", () => {
    const options = [{ const: "En línea", title: "En línea" }, { const: "Presencial", title: "Presencial" }]

    expect(normalized({ kind: "una", value: "En línea", options })).toMatchObject({ options, value: "En línea" })
    expect(refusal(() => normalized({ kind: "una", value: "", options: [{ const: "En línea", title: "Virtual" }] }))).toEqual(["Las opciones de la respuesta no son válidas."])
  })
})
