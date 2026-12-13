import { describe, expect, it } from "vitest"
import { formQuestions, templateFormSchema, type TemplateForm } from "../schemas/templateForm"
import { decidedForm, ruleHolds, syllabusForm } from "./systemRules"

const base = { obligatoria: true }
const asked = (clave: string, rest: Record<string, unknown>) => ({ ...base, clave, nombre: clave, ...rest })
const practices = { dato: "horas_practicas", regla: "diferente", valor: "0" }
const formOf = (...preguntas: unknown[]): TemplateForm => templateFormSchema.parse({ secciones: [{ clave: "evaluacion", titulo: "Evaluación", preguntas }] })
const keys = (form: TemplateForm) => formQuestions(form).map(({ question }) => [question.clave, question.mostrar_si?.pregunta ?? null])

const branches = (segun: unknown, rest: Record<string, unknown> = {}) => [
  asked("practicas", { tipo: "opciones", ajustes: { opciones: ["Sí", "No"], ...(segun ? { segun } : {}) }, ...rest }),
  asked("con", { tipo: "parrafo", mostrar_si: { pregunta: "practicas", opciones: ["Sí"] } }),
  asked("sin", { tipo: "parrafo", mostrar_si: { pregunta: "practicas", opciones: ["No"] } }),
]

describe("ruleHolds", () => {
  it("compares the system data as a number or as a text", () => {
    const hours = (value: string) => ({ horas_practicas: value })
    const rule = (regla: string, valor?: string) => ({ dato: "horas_practicas", regla, valor }) as never
    const holds = (regla: string, valor: string | undefined, values: string[]) => values.map((value) => ruleHolds(rule(regla, valor), hours(value)))

    expect(holds("existe", undefined, ["16", "0", "0.00", "", " ", "Presencial"])).toEqual([true, false, false, false, false, true])
    expect(holds("diferente", "0", ["16", "0", "0,0", ""])).toEqual([true, false, false, false])
    expect(holds("igual", "en línea", ["En línea", "Presencial"])).toEqual([true, false])
    expect(holds("mayor", "10", ["16", "10", "9", "", "texto"])).toEqual([true, false, false, false, false])
    expect(holds("menor", "2,5", ["2", "2.5", ""])).toEqual([true, false, true])
    expect(ruleHolds(rule("existe"), {})).toBe(false)
  })
})

describe("syllabusForm", () => {
  it("keeps what the system data shows and takes out the question the system answers", () => {
    const form = formOf(asked("tema", { tipo: "corta" }), ...branches(practices))

    expect(keys(syllabusForm(form, { horas_practicas: "16" }))).toEqual([["tema", null], ["con", null]])
    expect(keys(syllabusForm(form, { horas_practicas: "0" }))).toEqual([["tema", null], ["sin", null]])
  })

  it("leaves a form the teacher answers as it is", () => {
    const form = formOf(...branches(null))

    expect(syllabusForm(form, { horas_practicas: "16" })).toBe(form)
  })

  it("takes out what hangs from a hidden question, and keeps the teacher's condition above the system's", () => {
    const nested = asked("detalle", { tipo: "opciones", ajustes: { opciones: ["Sí", "No"] }, mostrar_si: { pregunta: "practicas", opciones: ["Sí"] } })
    const inside = asked("cual", { tipo: "corta", mostrar_si: { pregunta: "detalle", opciones: ["Sí"] } })
    const [source] = branches(practices)
    expect(keys(syllabusForm(formOf(source, nested, inside), { horas_practicas: "0" }))).toEqual([])
    expect(keys(syllabusForm(formOf(source, nested, inside), { horas_practicas: "8" }))).toEqual([["detalle", null], ["cual", "detalle"]])

    const first = asked("taller", { tipo: "opciones", ajustes: { opciones: ["Sí", "No"] } })
    const under = branches(practices, { mostrar_si: { pregunta: "taller", opciones: ["Sí"] } })
    expect(keys(syllabusForm(formOf(first, ...under), { horas_practicas: "8" }))).toEqual([["taller", null], ["con", "taller"]])
  })

  it("leaves out a section that ends up without questions, not one that was already empty", () => {
    const form = templateFormSchema.parse({
      secciones: [
        { clave: "vacia", titulo: "Vacía", preguntas: [] },
        { clave: "evaluacion", titulo: "Evaluación", preguntas: branches(practices).slice(0, 2) },
      ],
    })
    expect(syllabusForm(form, {}).secciones.map(({ clave }) => clave)).toEqual(["vacia"])
  })
})

describe("decidedForm", () => {
  it("shows the case chosen for each question the system answers, and leaves the others as they are", () => {
    const other = asked("taller", { tipo: "opciones", ajustes: { opciones: ["Sí", "No"], segun: practices } })
    const under = asked("detalle", { tipo: "corta", mostrar_si: { pregunta: "taller", opciones: ["Sí"] } })
    const form = formOf(asked("tema", { tipo: "corta" }), ...branches(practices), other, under)

    expect(keys(decidedForm(form, { practicas: true }))).toEqual([["tema", null], ["con", null], ["taller", null], ["detalle", "taller"]])
    expect(keys(decidedForm(form, { practicas: false, taller: true }))).toEqual([["tema", null], ["sin", null], ["detalle", null]])
    expect(keys(syllabusForm(decidedForm(form, { practicas: false }), { horas_practicas: "0" }))).toEqual([["tema", null], ["sin", null]])
  })
})
