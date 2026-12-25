import { describe, expect, it } from "vitest"
import { templateFormSchema, type TemplateForm } from "../schemas/templateForm"
import { carriedAnswers, formChanges, isCorrection } from "./formChanges"
import { acceptedAnswers } from "./templateAnswers"

const question = (clave: string, nombre: string, tipo = "corta", ajustes?: unknown) => ({ clave, nombre, obligatoria: true, tipo, ...(ajustes ? { ajustes } : {}) })
const formOf = (...preguntas: unknown[]): TemplateForm => templateFormSchema.parse({ secciones: [{ clave: "s", titulo: "S", preguntas }] })
const choice = (clave: string, opciones: string[], tipo = "desplegable") => question(clave, "Campus", tipo, { opciones })

describe("reconocer una opción corregida", () => {
  it.each([
    ["Alpachca", "Alpachaca"],
    ["campus matriz", "Campus Matriz"],
    ["Matriz", "Matriz (Guaranda)"],
    ["Teórico", "Teórica"],
  ])("«%s» → «%s» es la misma", (before, now) => expect(isCorrection(before, now)).toBe(true))

  it.each([
    ["Presencial", "Semipresencial"],
    ["Legal", "Ilegal"],
    ["Con discapacidad", "Sin discapacidad"],
    ["Aplica", "No aplica"],
    ["Nivel 1", "Nivel 2"],
    ["Virtual", "Virtual y presencial"],
    ["Matriz", "San Miguel"],
    ["+", "-"],
  ])("«%s» → «%s» es otra", (before, now) => expect(isCorrection(before, now)).toBe(false))
})

describe("qué cambió entre dos formularios", () => {
  it("una pregunta eliminada y vuelta a crear con el mismo nombre sigue siendo la misma", () => {
    const before = formOf(question("metodologia", "Metodología", "parrafo"), question("tema", "Tema"))
    const now = formOf(question("metodologia_2", "METODOLOGIA", "parrafo"), question("tema", "Tema de clase"))
    const changes = formChanges(before, now)
    expect(changes.keys).toEqual({ metodologia_2: "metodologia" })
    expect(changes.names).toEqual({ metodologia: "Metodología", tema: "Tema" })
    expect(carriedAnswers({ metodologia: "Texto", tema: "Redes" }, changes)).toEqual({ metodologia_2: "Texto", tema: "Redes" })
  })

  it("no pisa lo que ya se respondió en la pregunta nueva", () => {
    const changes = formChanges(formOf(question("a", "Tema")), formOf(question("b", "Tema")))
    expect(carriedAnswers({ a: "Antes", b: "Ahora" }, changes)).toEqual({ a: "Antes", b: "Ahora" })
  })

  it("una pregunta con otro nombre es otra", () => {
    expect(formChanges(formOf(question("a", "Tema")), formOf(question("b", "Objetivo"))).keys).toEqual({})
  })

  it("lleva la opción elegida a su texto corregido, también en casillas y en una pregunta recreada", () => {
    const before = formOf(choice("campus", ["Matriz", "Alpachca", "San Miguel"]), choice("recursos", ["Aula", "Laboratrio"], "casillas"))
    const now = formOf(choice("sede", ["Matriz", "Alpachaca", "San Miguel"]), choice("recursos", ["Aula", "Laboratorio"], "casillas"))
    const changes = formChanges(before, now)
    expect(changes.options).toEqual({ sede: { Alpachca: "Alpachaca" }, recursos: { Laboratrio: "Laboratorio" } })
    expect(carriedAnswers({ campus: "Alpachca", recursos: ["Aula", "Laboratrio"] }, changes)).toEqual({ sede: "Alpachaca", recursos: ["Aula", "Laboratorio"] })
  })

  it("si no está claro cuál es, no adivina", () => {
    const changes = formChanges(formOf(choice("campus", ["Matriz"])), formOf(choice("campus", ["Matriz (Guaranda)", "Matriz (San Miguel)"])))
    expect(changes.options).toEqual({})
    expect(formChanges(formOf(choice("campus", ["Laboratorio A", "Laboratorio B"])), formOf(choice("campus", ["Laboratorios"]))).options).toEqual({})
  })
})

describe("pasar una respuesta de un tipo a otro", () => {
  const doc = (...lines: string[]) => ({ type: "doc", content: lines.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })) })
  const kept = (tipo: string, answer: unknown, ajustes?: unknown) => acceptedAnswers(formOf(question("p", "P", tipo, ajustes)), { p: answer }).p

  it("entre lista, párrafo y respuesta corta se conserva lo escrito", () => {
    expect(kept("parrafo", ["Uno", "Dos"])).toEqual(doc("Uno", "Dos"))
    expect(kept("lista", doc("Uno", "", "Dos"))).toEqual(["Uno", "Dos"])
    expect(kept("lista", "Solo una")).toEqual(["Solo una"])
    expect(kept("corta", ["Uno", "Dos"])).toBe("Uno, Dos")
  })

  it("entre «Elegir una» y «Elegir varias», y de texto a número, cuando cabe", () => {
    expect(kept("casillas", "Aula", { opciones: ["Aula", "Campo"] })).toEqual(["Aula"])
    expect(kept("desplegable", ["Aula"], { opciones: ["Aula", "Campo"] })).toBe("Aula")
    expect(kept("desplegable", ["Aula", "Campo"], { opciones: ["Aula", "Campo"] })).toBeUndefined()
    expect(kept("numero", "12")).toBe(12)
    expect(kept("numero", "doce")).toBeUndefined()
    expect(kept("corta", 3.5)).toBe("3,5")
  })
})
