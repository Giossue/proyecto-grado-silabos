import { describe, expect, it } from "vitest"
import { questionDocument } from "@silabos/shared/lib/formDocuments"
import { formQuestionSchema } from "@silabos/shared/schemas/templateForm"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { answerOf, fittingAnswer, valueOf } from "@/lib/questionAnswers"
import { stableJson } from "@/lib/stableJson"

const doc = (...lines: string[]): DocumentNode => ({ type: "doc", content: lines.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })) })
const field = (tipo: string, ajustes?: unknown) => ({ template: questionDocument(formQuestionSchema.parse({ clave: "p", nombre: "P", obligatoria: false, tipo, ...(ajustes ? { ajustes } : {}) })) })

describe("una respuesta del equipo con la forma de la pregunta de hoy", () => {
  it("pasa entre párrafo, lista y respuesta corta como lo hace el servidor", () => {
    expect(fittingAnswer(field("lista"), doc("Uno", "Dos"))).toEqual(["Uno", "Dos"])
    expect(fittingAnswer(field("parrafo"), ["Uno", "Dos"])).toEqual(doc("Uno", "Dos"))
    expect(fittingAnswer(field("corta"), "Redes")).toBe("Redes")
    expect(answerOf({ ...field("lista"), value: valueOf(field("lista"), ["Uno"]) })).toEqual(["Uno"])
  })

  it("es nula si ya no cabe, y una respuesta en blanco sigue en blanco", () => {
    expect(fittingAnswer(field("desplegable", { opciones: ["A", "B"] }), "C")).toBeNull()
    expect(fittingAnswer(field("numero"), doc("doce"))).toBeNull()
    expect(fittingAnswer(field("lista"), null)).toBeNull()
  })

  it("lee la respuesta también en un sílabo enviado, que llega sin la pregunta en blanco", () => {
    expect(answerOf({ value: valueOf(field("lista"), ["Uno"]) })).toEqual(["Uno"])
  })

  it("una fila vacía es la misma aunque el servidor la devuelva como «[]»", () => {
    expect(stableJson({ fila: [{ autor: "Ana" }, {}] })).toBe(stableJson({ fila: [{ autor: "Ana" }, []] }))
    expect(stableJson({ fila: [{ autor: "Ana" }] })).not.toBe(stableJson({ fila: [{ autor: "Luis" }] }))
  })
})
