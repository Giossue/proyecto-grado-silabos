import { describe, expect, it } from "vitest"
import { answerProblem, clippedText, FREE_TEXT_KIND, responseAttrs, responseProblem, WRONG_CELLS, TEXT_RULES, textAnswerProblem, textRuleProblem } from "./responseKinds"
import { documentQuestion, questionDocument } from "./formDocuments"
import { answerSchemaFor } from "./templateAnswers"
import { formQuestionSchema } from "../schemas/templateForm"

const base = { clave: "correo", nombre: "Correo", obligatoria: false }

describe("Recortar un texto", () => {
  it("no parte un emoji en el límite", () => {
    expect(clippedText("ab😀c", 3)).toBe("ab")
    expect(clippedText("ab😀c", 4)).toBe("ab😀")
    expect(clippedText("abc", 9)).toBe("abc")
  })
})

describe("Lo que una respuesta incumple", () => {
  const response = (attrs: Record<string, unknown>) => ({ type: "response", attrs: { options: [], ...attrs } as never })
  const table = { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph", content: [response({ kind: "numero", id: "horas", minValue: 1, maxValue: 5 })] }] }] }] }

  it("vale para una respuesta suelta y para las celdas de una tabla", () => {
    expect(responseProblem(responseAttrs(response({ kind: "numero", maxValue: 5, value: 9 })))).toBe("Escriba un número entero hasta 5.")
    expect(responseProblem(responseAttrs(response({ kind: "numero", maxValue: 5, value: null })))).toBeNull()
    expect(responseProblem(responseAttrs(response({ kind: "tabla", table, value: { horas: 9 } })))).toBe(WRONG_CELLS)
    expect(responseProblem(responseAttrs(response({ kind: "tabla", table, value: { horas: 5 } })))).toBeNull()
    expect(responseProblem(responseAttrs(response({ kind: "tabla", table, value: {} })))).toBeNull()
  })
})

describe("Validación de texto de «Respuesta corta»", () => {
  it("cada regla acepta lo correcto y rechaza lo demás, con su mensaje o uno por omisión", () => {
    expect(textAnswerProblem({ textRule: "contiene", textValue: "UEB" }, "la ueb")).toBeNull()
    expect(textAnswerProblem({ textRule: "contiene", textValue: "UEB" }, "otra")).toBe("La respuesta debe contener «UEB».")
    expect(textAnswerProblem({ textRule: "no_contiene", textValue: "x" }, "xyz")).toBe("La respuesta no debe contener «x».")
    expect(textAnswerProblem({ textRule: "correo" }, "a@b.co")).toBeNull()
    expect(textAnswerProblem({ textRule: "correo" }, "a@b")).toBe("Escriba un correo electrónico válido.")
    expect(textAnswerProblem({ textRule: "url" }, "https://ueb.edu.ec")).toBeNull()
    expect(textAnswerProblem({ textRule: "url" }, "ueb.edu.ec")).toBe("Escriba un enlace que empiece con http:// o https://.")
    expect(textAnswerProblem({ textRule: "longitud_minima", textValue: "3" }, "ab")).toBe("Escriba al menos 3 caracteres.")
    expect(textAnswerProblem({ textRule: "longitud_maxima", textValue: "3" }, "abcd")).toBe("Escriba hasta 3 caracteres.")
    expect(textAnswerProblem({ textRule: "longitud_maxima", textValue: "3", textMessage: "Muy largo" }, "abcd")).toBe("Muy largo")
  })

  it("no se ofrece ninguna regla que ejecute un código escrito a mano", () => {
    expect(TEXT_RULES.map((rule) => rule.id)).toEqual(["contiene", "no_contiene", "correo", "url", "longitud_minima", "longitud_maxima"])
  })

  it("una pregunta guardada con la expresión regular de antes se lee sin regla, y su respuesta no se evalúa", () => {
    const earlier = { regla: "patron", valor: "^(a+)+$", mensaje: "Formato incorrecto" }
    const question = formQuestionSchema.parse({ ...base, tipo: "corta", ajustes: { validacion: earlier } })
    expect(question).not.toHaveProperty("ajustes")
    expect(question).toEqual(formQuestionSchema.parse({ ...base, tipo: "corta" }))
    expect(answerSchemaFor(question).safeParse(`${"a".repeat(200)}!`).success).toBe(true)
    expect(textAnswerProblem({ textRule: earlier.regla, textValue: earlier.valor }, `${"a".repeat(200)}!`)).toBeNull()
  })

  it("una respuesta vacía no se valida (solo «Obligatoria» la pide) y sin regla todo vale", () => {
    expect(textAnswerProblem({ textRule: "correo" }, "")).toBeNull()
    expect(textAnswerProblem({}, "lo que sea")).toBeNull()
    expect(answerProblem(FREE_TEXT_KIND, "mal", { singleLine: true, textRule: "correo" })).toBe("Escriba un correo electrónico válido.")
    expect(answerProblem(FREE_TEXT_KIND, "mal", { singleLine: false, textRule: "correo" })).toBeNull()
  })

  it("la regla misma se revisa: falta el valor o no es número", () => {
    expect(textRuleProblem("contiene", " ")).toBe("Escriba el texto que debe llevar.")
    expect(textRuleProblem("longitud_minima", "abc")).toBe("Escriba un número de caracteres de 1 a 3000.")
    expect(textRuleProblem("correo", undefined)).toBeNull()
  })

  it("se guarda en `ajustes.validacion`, vuelve idéntica del documento y una corta sin regla queda como antes", () => {
    const saved = formQuestionSchema.parse({ ...base, tipo: "corta", ajustes: { validacion: { regla: "longitud_maxima", valor: "10", mensaje: "Muy largo" } } })
    const document = questionDocument(saved)
    expect(documentQuestion("correo", "Correo", document)).toMatchObject({ tipo: "corta", ajustes: { validacion: { regla: "longitud_maxima", valor: "10", mensaje: "Muy largo" } } })
    const plain = formQuestionSchema.parse({ ...base, tipo: "corta" })
    expect(documentQuestion("correo", "Correo", questionDocument(plain))).not.toHaveProperty("ajustes")
  })

  it("el esquema rechaza una regla sin valor o que no existe y nombra la pregunta", () => {
    const bad = formQuestionSchema.safeParse({ ...base, tipo: "corta", ajustes: { validacion: { regla: "contiene" } } })
    expect(bad.success).toBe(false)
    expect(JSON.stringify(bad.error?.issues)).toContain("Escriba el texto que debe llevar en «Correo»")
    expect(formQuestionSchema.safeParse({ ...base, tipo: "corta", ajustes: { validacion: { regla: "inventada" } } }).success).toBe(false)
  })

  it("al guardar la respuesta, la que rompe la regla se rechaza con el mensaje del administrador", () => {
    const question = formQuestionSchema.parse({ ...base, tipo: "corta", ajustes: { validacion: { regla: "correo", mensaje: "Use su correo institucional" } } })
    const schema = answerSchemaFor(question)
    expect(schema.safeParse("ana@ueb.edu.ec").success).toBe(true)
    const bad = schema.safeParse("ana")
    expect(bad.success).toBe(false)
    expect(bad.error?.issues[0]?.message).toBe("Use su correo institucional")
  })
})
