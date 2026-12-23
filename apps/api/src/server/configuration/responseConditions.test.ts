import { describe, expect, it } from "vitest"
import { clearHidden, conditionShows, evaluateConditions, usedOptions } from "./responseConditions"
import { defineCondition, TemplateValidationError } from "./templateRuntime"

const response = (id: string, value: unknown, extra: Record<string, unknown> = {}) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", id, value, ...extra } }] }] })

describe("condiciones con varias reglas", () => {
  const rich = {
    response: "nota",
    options: [],
    union: "y",
    rules: [
      { response: "nota", test: "mayor", value: "7" },
      { response: "nombre", test: "contiene", value: "ana" },
    ],
  }

  it("oculta o muestra según todas (Y) o alguna (O) de las reglas, y la forma vieja sigue igual", () => {
    const fields = [
      { key: "nombre", document: response("nombre", "Ana Pérez") },
      { key: "nota", document: response("nota", "8") },
      { key: "extra", document: response("extra", "") },
    ]
    expect(evaluateConditions(fields, { extra: rich }, {}).hidden.has("extra")).toBe(false)
    expect(evaluateConditions([{ ...fields[0]!, document: response("nombre", "Luis") }, fields[1]!, fields[2]!], { extra: rich }, {}).hidden.has("extra")).toBe(true)
    expect(evaluateConditions([{ ...fields[0]!, document: response("nombre", "Luis") }, fields[1]!, fields[2]!], { extra: { ...rich, union: "o" } }, {}).hidden.has("extra")).toBe(false)
    const choice = [{ key: "si", document: response("si", "o1") }, { key: "x", document: response("x", "") }]
    expect(evaluateConditions(choice, { x: { response: "si", options: ["o1"] } }, {}).hidden.has("x")).toBe(false)
    expect(evaluateConditions(choice, { x: { response: "si", options: ["o2"] } }, {}).hidden.has("x")).toBe(true)
  })

  it("un dato del sistema decide solo o junto con una respuesta", () => {
    const hours = { response: "sistema:horas_practicas", test: "mayor", value: "0" }
    const onlyHours = { response: hours.response, options: [], union: "o", rules: [hours] }
    const both = { ...onlyHours, union: "y", rules: [hours, { response: "nombre", test: "contiene", value: "ana" }] }
    const fields = [{ key: "nombre", document: response("nombre", "Ana") }, { key: "extra", document: response("extra", "") }]
    const hidden = (condition: Record<string, unknown>, data: Record<string, string>) => evaluateConditions(fields, { extra: condition }, data).hidden.has("extra")
    expect([hidden(onlyHours, { horas_practicas: "48" }), hidden(onlyHours, { horas_practicas: "0" }), hidden(onlyHours, { horas_practicas: "" })]).toEqual([false, true, true])
    expect([hidden(both, { horas_practicas: "48" }), hidden({ ...both, rules: [hours, { response: "nombre", test: "contiene", value: "luis" }] }, { horas_practicas: "48" })]).toEqual([false, true])
  })

  it("sin ninguna de las respuestas a la vista la condición no oculta, y vaciar lo oculto respeta las reglas", () => {
    expect(conditionShows(rich, new Map())).toBe(true)
    const answers = new Map<string, unknown>([["nota", "3"], ["nombre", "Ana"]])
    expect(conditionShows(rich, answers)).toBe(false)
    const document = response("extra", "escrito", { showIf: rich })
    const cleared = clearHidden(document, answers) as { content: { content: { attrs: { value: unknown } }[] }[] }
    expect(cleared.content[0]!.content[0]!.attrs.value).not.toBe("escrito")
  })

  it("las opciones de las reglas cuentan como usadas", () => {
    const used = usedOptions({ x: { response: "o", options: [], union: "o", rules: [{ response: "o", test: "es", options: ["a"] }, { response: "t", test: "vacia" }] } }, [])
    expect(used.get("o")).toEqual(["a"])
    expect(used.get("t")).toEqual([])
  })

  it("defineCondition acepta reglas completas y rechaza las incompletas", () => {
    expect(defineCondition({ response: "nota", options: [], union: "o", rules: [{ response: "nota", test: "mayor", value: "7" }, { response: "color", test: "es", options: ["rojo"] }] })).toMatchObject({ union: "o", rules: [{ test: "mayor", value: "7" }, { test: "es", options: ["rojo"] }] })
    expect(defineCondition({ response: "a", options: ["x"] })).toEqual({ response: "a", options: ["x"] })
    const bad = (rules: unknown) => () => defineCondition({ response: "nota", options: [], union: "y", rules })
    expect(bad([{ response: "nota", test: "mayor" }])).toThrow(TemplateValidationError)
    expect(bad([{ response: "nota", test: "inventada", value: "1" }])).toThrow(TemplateValidationError)
    expect(bad([{ response: "nota", test: "es", options: [] }])).toThrow(TemplateValidationError)
    expect(bad([])).toThrow(TemplateValidationError)
  })
})
