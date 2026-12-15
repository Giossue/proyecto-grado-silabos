import { describe, expect, it } from "vitest"
import { asSimple, conditionHolds, ruleHolds, runtimeHolds, runtimeOf, toRuntime, type Condition } from "./conditions"
import { formConditions } from "./formDocuments"
import { syllabusForm } from "./systemRules"
import { questionCondition, templateFormSchema } from "../schemas/templateForm"

const q = (clave: string, tipo: string, extra: Record<string, unknown> = {}) => ({ clave, nombre: clave.toUpperCase(), tipo, obligatoria: false, ...extra })
const form = (...preguntas: unknown[]) => templateFormSchema.parse({ secciones: [{ clave: "s", titulo: "S", preguntas }] })
const problems = (...preguntas: unknown[]): string[] => {
  const result = templateFormSchema.safeParse({ secciones: [{ clave: "s", titulo: "S", preguntas }] })
  return result.success ? [] : result.error.issues.map((issue) => issue.message)
}

describe("Condiciones de las preguntas", () => {
  it("cada comparación decide con su tipo de respuesta", () => {
    expect(ruleHolds({ pregunta: "a", prueba: "es", opciones: ["Sí"] }, "Sí")).toBe(true)
    expect(ruleHolds({ pregunta: "a", prueba: "no_es", opciones: ["Sí"] }, "No")).toBe(true)
    expect(ruleHolds({ pregunta: "a", prueba: "es", opciones: ["B"] }, ["A", "B"])).toBe(true)
    expect(ruleHolds({ pregunta: "a", prueba: "contiene", valor: "ueb" }, "La UEB")).toBe(true)
    expect(ruleHolds({ pregunta: "a", prueba: "contiene", valor: "" }, "x")).toBe(false)
    expect(ruleHolds({ pregunta: "a", prueba: "no_contiene", valor: "x" }, "abc")).toBe(true)
    expect(ruleHolds({ pregunta: "a", prueba: "mayor", valor: "3" }, 4)).toBe(true)
    expect(ruleHolds({ pregunta: "a", prueba: "mayor_igual", valor: "3,5" }, "3.5")).toBe(true)
    expect(ruleHolds({ pregunta: "a", prueba: "menor", valor: "3" }, "")).toBe(false)
    expect(ruleHolds({ pregunta: "a", prueba: "igual", valor: "Hola" }, "hola")).toBe(true)
    expect(ruleHolds({ pregunta: "a", prueba: "vacia" }, null)).toBe(true)
    expect(ruleHolds({ pregunta: "a", prueba: "no_vacia" }, [])).toBe(false)
  })

  it("Y pide todas las reglas y O basta con una", () => {
    const rules = [{ pregunta: "a", prueba: "mayor" as const, valor: "1" }, { pregunta: "b", prueba: "contiene" as const, valor: "x" }]
    const values: Record<string, unknown> = { a: 5, b: "z" }
    expect(conditionHolds({ union: "y", reglas: rules }, (key) => values[key])).toBe(false)
    expect(conditionHolds({ union: "o", reglas: rules }, (key) => values[key])).toBe(true)
  })

  it("una condición simple se guarda como siempre y se lee igual; la que no lo es, en `condiciones`", () => {
    const simple: Condition = { union: "o", reglas: [{ pregunta: "tiene", prueba: "es", opciones: ["Sí"] }] }
    expect(asSimple(simple)).toEqual({ pregunta: "tiene", opciones: ["Sí"] })
    expect(toRuntime(simple, (key) => key)).toEqual({ response: "tiene", options: ["Sí"] })
    const rich: Condition = { union: "y", reglas: [{ pregunta: "n", prueba: "mayor", valor: "2" }, { pregunta: "t", prueba: "contiene", valor: "x" }] }
    expect(asSimple(rich)).toBeNull()
    const runtime = toRuntime(rich, (key) => `r_${key}`)
    expect(runtime).toMatchObject({ response: "r_n", options: [], union: "y", rules: [{ response: "r_n", test: "mayor", value: "2" }, { response: "r_t", test: "contiene", value: "x" }] })
    expect(runtimeOf(JSON.parse(JSON.stringify(runtime)))).toEqual(runtime)
    expect(runtimeOf({ response: "a", options: ["x", 3] })).toEqual({ response: "a", options: ["x"] })
    expect(runtimeHolds({ response: "a", options: ["x"] }, () => "x")).toBe(true)
    expect(runtimeHolds(runtime, (key) => ({ r_n: 3, r_t: "xx" })[key])).toBe(true)
  })

  it("el formulario acepta reglas sobre opciones, texto y número y rechaza lo que no cuadra", () => {
    const base = [q("n", "numero"), q("t", "corta"), q("o", "casillas", { ajustes: { opciones: ["A", "B"] } })]
    const ok = q("x", "corta", { condiciones: { union: "o", reglas: [{ pregunta: "n", prueba: "mayor", valor: "2" }, { pregunta: "t", prueba: "no_vacia" }, { pregunta: "o", prueba: "es", opciones: ["B"] }] } })
    expect(problems(...base, ok)).toEqual([])
    expect(questionCondition(form(...base, ok).secciones[0]!.preguntas[3]!)?.reglas).toHaveLength(3)
    const rule = (extra: Record<string, unknown>) => q("x", "corta", { condiciones: { union: "y", reglas: [extra] } })
    expect(problems(...base, rule({ pregunta: "n", prueba: "contiene", valor: "a" }))).toEqual(["«X» usa una comparación que «N» no admite"])
    expect(problems(...base, rule({ pregunta: "n", prueba: "mayor" }))).toEqual(["Escriba con qué se compara «N» para mostrar «X»"])
    expect(problems(...base, rule({ pregunta: "n", prueba: "mayor", valor: "abc" }))).toEqual(["Escriba un número para comparar «N» en «X»"])
    expect(problems(...base, rule({ pregunta: "o", prueba: "es" }))).toEqual(["Elija las opciones con que se muestra «X»"])
    expect(problems(...base, rule({ pregunta: "o", prueba: "es", opciones: ["Z"] }))).toEqual(["«X» se muestra según una opción que ya no existe"])
    expect(problems(rule({ pregunta: "n", prueba: "vacia" }), ...base)).toEqual(["«X» se muestra según una pregunta que ya no está antes"])
    expect(problems(...base, q("x", "corta", { mostrar_si: { pregunta: "o", opciones: ["A"] }, condiciones: { union: "y", reglas: [{ pregunta: "n", prueba: "vacia" }] } }))).toEqual(["«X» tiene dos condiciones; deje solo una"])
  })

  it("`formConditions` lleva ambas formas a los documentos y `syllabusForm` resuelve las reglas del sistema dentro de una condición con varias reglas", () => {
    const system = q("practicas", "opciones", { ajustes: { opciones: ["Sí", "No"], segun: { dato: "horas", regla: "mayor", valor: "0" } } })
    const text = q("t", "corta")
    const child = q("detalle", "corta", { condiciones: { union: "y", reglas: [{ pregunta: "practicas", prueba: "es", opciones: ["Sí"] }, { pregunta: "t", prueba: "no_vacia" }] } })
    const built = form(system, text, child)
    expect(formConditions(built).detalle).toMatchObject({ union: "y", rules: [{ test: "es" }, { test: "no_vacia" }] })

    const withHours = syllabusForm(built, { horas: "16" }).secciones[0]!.preguntas
    expect(withHours.map((item) => item.clave)).toEqual(["t", "detalle"])
    expect(questionCondition(withHours[1]!)).toEqual({ union: "y", reglas: [{ pregunta: "t", prueba: "no_vacia" }] })
    const without = syllabusForm(built, { horas: "0" }).secciones[0]!.preguntas
    expect(without.map((item) => item.clave)).toEqual(["t"])
  })
})
