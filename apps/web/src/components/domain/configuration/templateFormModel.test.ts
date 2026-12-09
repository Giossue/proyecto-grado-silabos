import { describe, expect, it } from "vitest"
import type { TemplateField } from "@/api/template"
import { cardLabel, cardOf, changeType, choosable, fieldBlocks, losesOptions, QUESTION_TYPES, TABLE_TYPE, withQuestion, type FormCard, type Question } from "@/components/domain/configuration/templateFormModel"
import { emptyResponse, responseAttrs, type ResponseSettings } from "@silabos/shared/lib/responseKinds"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

const typeOf = (id: string) => QUESTION_TYPES.find((type) => type.id === id)!
const lone = (attrs: Record<string, unknown>): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { options: [], ...attrs } as never }] }] })
const field = (content: DocumentNode): TemplateField => ({ id: "f1", key: "dato", label: "Dato", quien_llena: "carrera", content })
const questionOf = (content: DocumentNode): Question => {
  const card = cardOf(field(content)) as Extract<FormCard, { kind: "pregunta" }>
  expect(card.kind).toBe("pregunta")
  return card.question
}
const answerOf = (content: DocumentNode) => content.content![0]!.content![0]!.attrs

describe("el tipo de una tarjeta se deduce de lo guardado", () => {
  it("una respuesta corta, un número, una escala, una fecha y una hora salen con su tipo", () => {
    expect(questionOf(lone({ kind: "texto", value: "", singleLine: true })).type.label).toBe("Respuesta corta")
    expect(questionOf(lone({ kind: "texto", value: "", format: false })).type.label).toBe("Párrafo")
    expect(questionOf(lone({ kind: "numero", value: null, numberFormat: "horas" })).type.label).toBe("Número")
    expect(questionOf(lone({ kind: "escala", value: null, scaleMin: 0 })).type.label).toBe("Escala lineal")
    expect(questionOf(lone({ kind: "fecha", value: "" })).type.label).toBe("Fecha")
    expect(questionOf(lone({ kind: "hora", value: "" })).type.label).toBe("Hora")
    expect(cardOf(field({ type: "doc", content: [{ type: "paragraph" }] })).kind).toBe("pregunta")
    expect((cardOf(field({ type: "doc", content: [{ type: "paragraph" }] })) as Extract<FormCard, { kind: "pregunta" }>).question.type.label).toBe("Párrafo")
  })
})

describe("el texto con respuestas", () => {
  const text = (value: string, bold = false): DocumentNode => ({ type: "text", text: value, ...(bold ? { marks: [{ type: "bold" }] } : {}) })
  const paragraph = (...content: DocumentNode[]): DocumentNode => ({ type: "paragraph", ...(content.length ? { content } : {}) })
  const doc = (...content: DocumentNode[]): DocumentNode => ({ type: "doc", content })
  const campus = emptyResponse("una", [{ const: "matriz", title: "Matriz" }], { display: "desplegable" }, { id: "campus" })
  const kindOf = (content: DocumentNode, quien_llena: TemplateField["quien_llena"] = "carrera"): string => cardOf({ ...field(content), quien_llena }).kind

  it("un campo del docente con texto inicial o con respuestas dentro de una frase es «Texto con respuestas»", () => {
    expect(kindOf(doc(paragraph(text("Ninguno"))))).toBe("texto-respuestas")
    expect(kindOf(doc(paragraph(text("Campus "), campus)))).toBe("texto-respuestas")
    expect(kindOf(doc(paragraph(text("Desde "), emptyResponse("fecha"), text(" hasta "), emptyResponse("fecha"))))).toBe("texto-respuestas")
    expect(kindOf(doc(paragraph(text("Se aplicará el código de ética")), { type: "bulletList", content: [{ type: "listItem", content: [paragraph(text("Puntualidad:", true), text(" en clase"))] }] }))).toBe("texto-respuestas")
    expect(kindOf(doc({ type: "bulletList", content: [{ type: "listItem", content: [paragraph(campus)] }] }))).toBe("texto-respuestas")
    expect(cardLabel({ kind: "texto-respuestas" })).toBe("Texto con respuestas")
  })

  it("una respuesta sola, un campo vacío, el texto fijo y los diseños con tabla siguen como antes", () => {
    expect(kindOf(doc(paragraph(campus)))).toBe("pregunta")
    expect(kindOf(doc(paragraph()))).toBe("pregunta")
    expect(kindOf(doc(paragraph(text("Revisado por biblioteca"))), "institucional")).toBe("texto-fijo")
    expect(kindOf(doc(paragraph(text("Campus "), campus)), "institucional")).toBe("diseno-fijo")
    expect(kindOf(doc(paragraph(text("Firma:")), { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [paragraph(campus)] }] }] }))).toBe("diseno-fijo")
    expect(kindOf(doc(paragraph(text("Unidades")), { type: "documentBlock", attrs: { kind: "unidades", props: {}, value: {} } }))).toBe("diseno-fijo")
  })
})

describe("cambiar el tipo de una tarjeta", () => {
  const rewrite = (content: DocumentNode, to: string) => {
    const question = questionOf(content)
    return answerOf(withQuestion(content, question, changeType(question, typeOf(to))))
  }

  it("de párrafo a respuesta corta guarda «una sola línea», sin formato y con la ayuda y lo escrito", () => {
    expect(rewrite(lone({ kind: "texto", value: "Aula 3", format: true, help: "Nombre del aula" }), "corta")).toEqual({ kind: "texto", options: [], value: "Aula 3", help: "Nombre del aula", singleLine: true })
    expect(rewrite(lone({ kind: "texto", value: "Aula 3", singleLine: true, required: false }), "parrafo")).toEqual({ kind: "texto", options: [], value: "Aula 3", required: false, format: false })
  })

  it("a número, escala, fecha u hora escribe la respuesta vacía de ese tipo y conserva lo que sirve", () => {
    const paragraph = lone({ kind: "texto", value: "x", format: false, required: false, id: "r_dato" })
    expect(rewrite(paragraph, "numero")).toEqual({ kind: "numero", options: [], value: null, required: false, id: "r_dato" })
    expect(rewrite(paragraph, "escala")).toEqual({ kind: "escala", options: [], value: null, required: false, id: "r_dato" })
    expect(rewrite(paragraph, "fecha")).toEqual({ kind: "fecha", options: [], value: "", required: false, id: "r_dato" })
    expect(rewrite(lone({ kind: "escala", value: null, scaleMax: 7 }), "hora")).toEqual({ kind: "hora", options: [], value: "" })
  })

  it("avisa antes de perder las opciones al pasar a un tipo sin opciones", () => {
    const choice = questionOf({ type: "doc", content: [{ type: "paragraph", content: [emptyResponse("una", [{ const: "o1", title: "Aula" }])] }] })
    expect(["numero", "escala", "fecha", "hora", "corta"].map((id) => losesOptions(choice, typeOf(id)))).toEqual([true, true, true, true, true])
    expect(losesOptions(questionOf(lone({ kind: "numero", value: null })), typeOf("escala"))).toBe(false)
  })

  it("la tabla se puede elegir en el menú y también avisa antes de perder las opciones", () => {
    const choice = questionOf({ type: "doc", content: [{ type: "paragraph", content: [emptyResponse("una", [{ const: "o1", title: "Aula" }])] }] })
    expect(QUESTION_TYPES.filter((type) => !choosable(type))).toEqual([])
    expect([losesOptions(choice, TABLE_TYPE), losesOptions(questionOf(lone({ kind: "texto", value: "" })), TABLE_TYPE)]).toEqual([true, false])
  })
})

describe("las tablas de una tarjeta", () => {
  it("se leen en su orden, una vez cada una", () => {
    const block = (kind: string): DocumentNode => ({ type: "documentBlock", attrs: { kind, props: {}, value: {} } })
    expect(fieldBlocks(field({ type: "doc", content: [block("unidades"), { type: "paragraph" }, block("evaluacion"), block("unidades")] }))).toEqual(["unidades", "evaluacion"])
    expect(fieldBlocks(field({ type: "doc", content: [{ type: "paragraph" }] }))).toEqual([])
  })
})

describe("los ajustes de una tarjeta", () => {
  const set = (content: DocumentNode, settings: ResponseSettings) => answerOf(withQuestion(content, questionOf(content), { settings }))

  it("el formato del número y los extremos de la escala se escriben con las reglas de la respuesta", () => {
    expect(set(lone({ kind: "numero", value: 4 }), { numberFormat: "horas" })).toEqual({ kind: "numero", options: [], value: 4, numberFormat: "horas" })
    expect(set(lone({ kind: "numero", value: null, numberFormat: "horas" }), { numberFormat: "numero" })).toEqual({ kind: "numero", options: [], value: null })
    expect(set(lone({ kind: "escala", value: null }), { scaleMin: 0, maxLabel: "  Mucho " })).toEqual({ kind: "escala", options: [], value: null, scaleMin: 0, maxLabel: "Mucho" })
    expect(responseAttrs({ type: "response", attrs: set(lone({ kind: "escala", value: null, scaleMax: 7 }), { scaleMax: 5 }) as never })).toEqual({ kind: "escala", options: [], value: null })
  })
})
