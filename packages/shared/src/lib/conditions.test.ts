import { describe, expect, it } from "vitest"
import { asSimple, conditionHolds, ruleHolds, runtimeHolds, runtimeOf, systemAnswers, testsOfDatum, toRuntime, type Condition } from "./conditions"
import { formConditions } from "./formDocuments"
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

  it("una regla sobre un dato del sistema viaja con su prefijo y un número que falta cuenta como 0", () => {
    const some: Condition = { union: "o", reglas: [{ dato: "horas_practicas", prueba: "mayor", valor: "0" }] }
    const none: Condition = { union: "o", reglas: [{ dato: "horas_practicas", prueba: "igual", valor: "0" }] }
    const shows = (condition: Condition, value: string) => {
      const answers = systemAnswers({ horas_practicas: value })
      return runtimeHolds(runtimeOf(JSON.parse(JSON.stringify(toRuntime(condition, (key) => key))))!, (response) => answers[response])
    }
    expect(asSimple(some)).toBeNull()
    expect(toRuntime(some, () => "otra")).toEqual({ response: "sistema:horas_practicas", options: [], union: "o", rules: [{ response: "sistema:horas_practicas", test: "mayor", value: "0" }] })
    expect(["48", "16.5", "0", ""].map((hours) => [shows(some, hours), shows(none, hours)])).toEqual([[true, false], [true, false], [false, true], [false, true]])
    expect(ruleHolds({ dato: "modalidad_estudio", prueba: "igual", valor: "en línea" }, "En línea")).toBe(true)
    expect(ruleHolds({ dato: "modalidad_estudio", prueba: "vacia" }, "")).toBe(true)
    expect(ruleHolds({ dato: "codigo_asignatura", prueba: "contiene", valor: "0" }, "")).toBe(false)
    expect(testsOfDatum(true)).toEqual(["igual", "distinta", "mayor", "menor", "mayor_igual", "menor_igual"])
    expect(testsOfDatum(false)).toContain("contiene")
  })

  it("el formulario acepta reglas sobre un dato, también con otras sobre preguntas, y rechaza las incompletas", () => {
    const rule = (...reglas: Record<string, unknown>[]) => q("x", "corta", { condiciones: { union: "y", reglas } })
    expect(problems(rule({ dato: "horas_practicas", prueba: "mayor", valor: "0" }))).toEqual([])
    expect(problems(q("t", "corta"), rule({ dato: "horas_practicas", prueba: "igual", valor: "0" }, { pregunta: "t", prueba: "no_vacia" }))).toEqual([])
    expect(problems(rule({ dato: "horas_practicas", prueba: "mayor" }))).toEqual(["Escriba con qué se compara el dato para mostrar «X»"])
    expect(problems(rule({ dato: "horas_practicas", prueba: "mayor", valor: "muchas" }))).toEqual(["Escriba un número para comparar el dato en «X»"])
    expect(problems(rule({ dato: "horas_practicas", prueba: "es", opciones: ["Sí"] }))).toEqual(["«X» usa una comparación que un dato del sistema no admite"])
    expect(problems(rule({ dato: "horas_practicas", pregunta: "t", prueba: "vacia" }))).toEqual(["Complete la regla de la condición"])
    expect(problems(rule({ prueba: "vacia" }))).toEqual(["Complete la regla de la condición"])
  })

  it("`formConditions` lleva ambas formas a los documentos, con los ids de las respuestas", () => {
    const first = q("o", "opciones", { ajustes: { opciones: ["Sí", "No"] } })
    const text = q("t", "corta")
    const simple = q("uno", "corta", { mostrar_si: { pregunta: "o", opciones: ["Sí"] } })
    const child = q("detalle", "corta", { condiciones: { union: "y", reglas: [{ pregunta: "o", prueba: "es", opciones: ["Sí"] }, { pregunta: "t", prueba: "no_vacia" }] } })
    const conditions = formConditions(form(first, text, simple, child))
    expect(conditions.uno).toEqual({ response: "o", options: ["Sí"] })
    expect(conditions.detalle).toMatchObject({ union: "y", rules: [{ test: "es" }, { test: "no_vacia" }] })
  })
})
