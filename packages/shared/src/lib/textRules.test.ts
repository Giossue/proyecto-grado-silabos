import { describe, expect, it } from "vitest"
import { answerProblem, FREE_TEXT_KIND, textAnswerProblem, textRuleProblem } from "./responseKinds"
import { documentQuestion, questionDocument } from "./formDocuments"
import { answerSchemaFor } from "./templateAnswers"
import { formQuestionSchema } from "../schemas/templateForm"

const base = { clave: "correo", nombre: "Correo", obligatoria: false }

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
    expect(textAnswerProblem({ textRule: "patron", textValue: "^\\d{3}$" }, "123")).toBeNull()
    expect(textAnswerProblem({ textRule: "patron", textValue: "^\\d{3}$", textMessage: "Tres dígitos" }, "12a")).toBe("Tres dígitos")
  })

  it("una respuesta vacía no se valida (solo «Obligatoria» la pide) y sin regla todo vale", () => {
    expect(textAnswerProblem({ textRule: "correo" }, "")).toBeNull()
    expect(textAnswerProblem({}, "lo que sea")).toBeNull()
    expect(answerProblem(FREE_TEXT_KIND, "mal", { singleLine: true, textRule: "correo" })).toBe("Escriba un correo electrónico válido.")
    expect(answerProblem(FREE_TEXT_KIND, "mal", { singleLine: false, textRule: "correo" })).toBeNull()
  })

  it("la regla misma se revisa: falta el valor, no es número o la expresión no compila", () => {
    expect(textRuleProblem("contiene", " ")).toBe("Escriba el texto que debe llevar.")
    expect(textRuleProblem("longitud_minima", "abc")).toBe("Escriba un número de caracteres de 1 a 3000.")
    expect(textRuleProblem("patron", "(")).toBe("La expresión regular no es válida.")
    expect(textRuleProblem("correo", undefined)).toBeNull()
  })

  it("se guarda en `ajustes.validacion`, vuelve idéntica del documento y una corta sin regla queda como antes", () => {
    const saved = formQuestionSchema.parse({ ...base, tipo: "corta", ajustes: { validacion: { regla: "longitud_maxima", valor: "10", mensaje: "Muy largo" } } })
    const document = questionDocument(saved)
    expect(documentQuestion("correo", "Correo", document)).toMatchObject({ tipo: "corta", ajustes: { validacion: { regla: "longitud_maxima", valor: "10", mensaje: "Muy largo" } } })
    const plain = formQuestionSchema.parse({ ...base, tipo: "corta" })
    expect(documentQuestion("correo", "Correo", questionDocument(plain))).not.toHaveProperty("ajustes")
  })

  it("el esquema rechaza una regla sin valor o con una expresión inválida y nombra la pregunta", () => {
    const bad = formQuestionSchema.safeParse({ ...base, tipo: "corta", ajustes: { validacion: { regla: "patron", valor: "(" } } })
    expect(bad.success).toBe(false)
    expect(JSON.stringify(bad.error?.issues)).toContain("La expresión regular no es válida")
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
