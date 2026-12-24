import { describe, expect, it } from "vitest"
import { schemaErrors } from "./issues"
import { NEW_PARALLELS_INCOMPLETE, newParallelsSchema, supportDocumentTypeSchema, SUPPORT_TYPE_HINT_MAX, SUPPORT_TYPE_NAME_MAX } from "./academic"
import { signingFormSchema } from "./signature"
import { CONDITION_OPTIONS_REQUIRED, RESPONSE_OPTIONS_REQUIRED, conditionChoiceSchema, responseToolSchema } from "./template"

const UUID = "01a1c5ba-2222-7000-8000-999999999999"

describe("client form schemas", () => {
  it("ask for the signature file and its password", async () => {
    expect(await schemaErrors(signingFormSchema, { certificate: null, password: "" })).toEqual({
      certificate: ["Elija su archivo .p12 o .pfx"],
      password: ["Escriba la clave de su firma"],
    })
    expect(await schemaErrors(signingFormSchema, { certificate: new File(["x"], "firma.p12"), password: "clave" })).toEqual({})
  })

  it("ask for the name of a support document, its hint, who uploads it and whether it is required", async () => {
    const valid = { name: "Proyecto de carrera", hint: "El vigente", required: true, institutional: false }
    expect(await schemaErrors(supportDocumentTypeSchema(), valid)).toEqual({})
    expect(Object.keys(await schemaErrors(supportDocumentTypeSchema(), { ...valid, name: "   ", hint: "  " }))).toEqual(["name", "hint"])
    expect(Object.keys(await schemaErrors(supportDocumentTypeSchema(), { ...valid, name: "a".repeat(SUPPORT_TYPE_NAME_MAX + 1), hint: "b".repeat(SUPPORT_TYPE_HINT_MAX + 1) }))).toEqual(["name", "hint"])
    expect(Object.keys(await schemaErrors(supportDocumentTypeSchema(), { name: "Guía" }))).toEqual(["hint", "required", "institutional"])
    expect(await schemaErrors(supportDocumentTypeSchema({ nameAvailable: async () => false }), valid)).toEqual({ name: ["Ya hay un documento con ese nombre."] })
  })

  it("require the shift and the teacher of new parallels", async () => {
    expect(Object.keys(await schemaErrors(newParallelsSchema(), { shift: "", user_id: "" })).sort()).toEqual(["shift", "user_id"])
    expect(await schemaErrors(newParallelsSchema(), { shift: "matutina", user_id: UUID })).toEqual({})
    expect(NEW_PARALLELS_INCOMPLETE).toBe("Elija la jornada y el docente de los nuevos paralelos")
  })

  it("need at least one option once a condition source is chosen", async () => {
    expect(await schemaErrors(conditionChoiceSchema, { source: "", options: [] })).toEqual({})
    expect(await schemaErrors(conditionChoiceSchema, { source: "campo", options: [] })).toEqual({ options: [CONDITION_OPTIONS_REQUIRED] })
    expect(await schemaErrors(conditionChoiceSchema, { source: "campo", options: ["a"] })).toEqual({})
  })
})

describe("response tool schema", () => {
  const values = { kind: "texto", options: [], required: true, help: "", minChoices: "", maxChoices: "", display: "lista", condition: { source: "", options: [] } }
  const two = [{ const: "o1", title: "Aula" }, { const: "o2", title: "Campo" }]

  it("checks how many choices to pick against the options", async () => {
    const free = responseToolSchema({ fixed: false, conditional: false, current: null })
    expect(await schemaErrors(free, values)).toEqual({})
    expect(await schemaErrors(free, { ...values, kind: "varias", minChoices: "1" })).toEqual({ settings: ["Escriba las opciones antes de fijar cuántas elegir."] })
    expect(await schemaErrors(free, { ...values, kind: "varias", options: two, minChoices: "3" })).toEqual({ settings: ["Cuántas elegir va de 1 a 2, el número de opciones."] })
    expect(await schemaErrors(free, { ...values, kind: "varias", options: two, minChoices: "2", maxChoices: "1" })).toEqual({ settings: ["El mínimo para elegir no puede superar el máximo."] })
    expect(await schemaErrors(free, { ...values, kind: "varias", options: two, minChoices: "1", maxChoices: "2" })).toEqual({})
  })

  it("asks for options and keeps the fixed choice counts when Administración fixed the response", async () => {
    const fixed = responseToolSchema({ fixed: true, conditional: false, current: { minChoices: 3 } })
    expect(Object.keys(await schemaErrors(fixed, { ...values, kind: "varias" }))).toEqual(["options", "settings"])
    expect(await schemaErrors(fixed, { ...values, kind: "varias", options: two })).toEqual({ settings: ["Esta respuesta pide elegir al menos 3: deje al menos 3 opciones."] })
    const capped = responseToolSchema({ fixed: true, conditional: false, current: { maxChoices: 1 } })
    expect(await schemaErrors(capped, { ...values, kind: "una", options: [] })).toEqual({ options: [RESPONSE_OPTIONS_REQUIRED], settings: ["Esta respuesta permite elegir hasta 1: deje al menos 1 opción."] })
  })

  it("asks for an option of «Mostrar solo si» only when the condition is shown", async () => {
    const condition = { source: "campo:0", options: [] }
    expect(await schemaErrors(responseToolSchema({ fixed: false, conditional: true, current: null }), { ...values, condition })).toEqual({ condition: ["Elija al menos una opción para «Mostrar solo si»"] })
    expect(await schemaErrors(responseToolSchema({ fixed: false, conditional: false, current: null }), { ...values, condition })).toEqual({})
  })

  it("turns the written settings into numbers", () => {
    const parsed = responseToolSchema({ fixed: false, conditional: false, current: null }).parse({ ...values, kind: "varias", options: two, help: "Ayuda", minChoices: " 1 ", maxChoices: "" })
    expect(parsed.settings).toEqual({ required: true, help: "Ayuda", minChoices: 1, maxChoices: undefined, display: "lista" })
  })
})
