// @vitest-environment node
import { describe, expect, it } from "vitest"
import { responseToolSchema } from "./template"

const schema = responseToolSchema({ fixed: false, conditional: false, current: null })
const values = (kind: string, extra: Record<string, unknown> = {}) => ({
  kind,
  options: [],
  required: true,
  help: "",
  minChoices: "",
  maxChoices: "",
  display: "lista",
  condition: { source: "", options: [] },
  ...extra,
})

describe("la herramienta de respuesta con una escala lineal", () => {
  it("lleva desde, hasta y las etiquetas de los extremos a los ajustes", () => {
    const parsed = schema.parse(values("escala", { scaleMin: "0", scaleMax: "10", minLabel: "Nada", maxLabel: "Mucho" }))
    expect(parsed.settings).toMatchObject({ scaleMin: 0, scaleMax: 10, minLabel: "Nada", maxLabel: "Mucho" })
  })

  it("rechaza una escala fuera de 0 o 1 hasta 2 a 10 y etiquetas largas, con el mismo mensaje del servidor", () => {
    const issues = (extra: Record<string, unknown>) => schema.safeParse(values("escala", extra)).error?.issues.map((issue) => issue.message) ?? []
    expect(issues({ scaleMin: "2", scaleMax: "5" })).toEqual(["La escala empieza en 0 o en 1."])
    expect(issues({ scaleMin: "1", scaleMax: "11" })).toEqual(["La escala termina en un número del 2 al 10."])
    expect(issues({ scaleMin: "1", scaleMax: "5", maxLabel: "x".repeat(41) })).toEqual(["Escriba cada etiqueta de la escala con hasta 40 caracteres."])
  })

  it("una respuesta sin escala sigue sin pedir esos campos", () => {
    expect(schema.parse(values("texto")).settings).toEqual({ required: true, help: "", minChoices: undefined, maxChoices: undefined, display: "lista" })
  })
})

describe("la herramienta de respuesta con una respuesta corta o un número", () => {
  it("lleva «una sola línea» y el formato del número a los ajustes", () => {
    expect(schema.parse(values("texto", { singleLine: true })).settings).toMatchObject({ singleLine: true })
    expect(schema.parse(values("numero", { numberFormat: "horas" })).settings).toMatchObject({ numberFormat: "horas" })
  })
})
