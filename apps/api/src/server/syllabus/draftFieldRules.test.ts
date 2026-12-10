// @vitest-environment node
import { describe, expect, it } from "vitest"
import type { PhpRecord } from "../configuration/phpValues"
import { templateFields } from "../configuration/templatePresentation"
import { toRuntime } from "../configuration/templateDraft"
import { normalizeFieldDocument, TemplateValidationError } from "../configuration/templateRuntime"
import { fieldId, goldenTemplate } from "../configuration/testing"
import { requestInput } from "../http/input"
import { draftDocument, FIXED_BLOCKS } from "./draftField"

const template = goldenTemplate()
const definition = template.definition
const fieldOf = (index: number) => templateFields(template).find((field) => field.id === fieldId(index))!
const text = (value: string): PhpRecord => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: value }] }] })

describe("the rules a draft save applies to one field", () => {
  it("answer with the document the save stores", () => {
    expect(draftDocument(fieldOf(8), undefined, text("Clase invertida."), definition)).toEqual({
      type: "doc",
      content: [{ type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text: "Clase invertida." }] }],
    })
  })

  it("refuse a document that adds or drops a table the template defines", () => {
    let caught: unknown
    try {
      draftDocument(fieldOf(6), undefined, text("Sin la tabla de unidades"), definition)
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(TemplateValidationError)
    expect(Object.values((caught as TemplateValidationError).errors).flat().length).toBeGreaterThan(0)
    expect(FIXED_BLOCKS).toBe("Los bloques de este campo los define la plantilla; el docente solo los responde.")
  })
})

describe("a draft save of a date, a time or a linear scale answer", () => {
  const space = (attrs: PhpRecord): PhpRecord => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { options: [], ...attrs } }] }] })
  const protectedDefinition = { ...definition, response_policy: "protected" }
  const saved = (template: PhpRecord, value: unknown) => {
    const document = draftDocument({ ...fieldOf(8), content: template }, undefined, space({ ...((template.content as PhpRecord[])[0].content as PhpRecord[])[0].attrs as PhpRecord, value }), protectedDefinition)
    return (((document.content as PhpRecord[])[0].content as PhpRecord[])[0].attrs as PhpRecord).value
  }
  const refused = (template: PhpRecord, value: unknown) => {
    try {
      saved(template, value)
    } catch (error) {
      if (error instanceof TemplateValidationError) return error.errors
      throw error
    }
    return null
  }

  it("stores a real date, a 24-hour time and a number of the scale", () => {
    expect(saved(space({ kind: "fecha", value: "" }), "2026-12-09")).toBe("2026-12-09")
    expect(saved(space({ kind: "hora", value: "" }), "18:05")).toBe("18:05")
    expect(saved(space({ kind: "escala", value: null, scaleMin: 0, scaleMax: 10 }), 10)).toBe(10)
  })

  it("refuses a bad date, a bad time and a number out of the scale with a Spanish message", () => {
    expect(refused(space({ kind: "fecha", value: "" }), "2026-13-01")).toEqual({ value: ["Elija una fecha válida en el calendario."] })
    expect(refused(space({ kind: "hora", value: "" }), "6 pm")).toEqual({ value: ["Escriba una hora válida, de 00:00 a 23:59."] })
    expect(refused(space({ kind: "escala", value: null }), 7)).toEqual({ value: ["Elija un número de la escala, de 1 a 5."] })
  })

  it("stores a cleared answer as unanswered", () => {
    expect(saved(space({ kind: "fecha", value: "", required: false }), "")).toBe("")
    expect(saved(space({ kind: "escala", value: null, required: false }), null)).toBeNull()
  })
})

describe("a draft save of a table answer", () => {
  const table: PhpRecord = {
    type: "table",
    content: ["tema", "horas"].map((id, index) => ({
      type: "tableRow",
      content: [
        { type: "tableCell", attrs: { backgroundColor: "#DBE5F1" }, content: [{ type: "paragraph", content: [{ type: "text", text: id === "tema" ? "Tema" : "Horas" }] }] },
        { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: index === 0 ? "texto" : "numero", options: [], value: null, id } }] }] },
      ],
    })),
  }
  const space = (value: unknown, design: PhpRecord = table): PhpRecord => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "tabla", options: [], value, table: design } }] }] })
  const protectedDefinition = { ...definition, response_policy: "protected" }
  const save = (value: unknown, design?: PhpRecord) => {
    const document = draftDocument({ ...fieldOf(8), content: space({}) }, undefined, space(value, design), protectedDefinition)
    return (((document.content as PhpRecord[])[0].content as PhpRecord[])[0].attrs as PhpRecord)
  }
  const refused = (work: () => unknown): string[] => {
    try {
      work()
    } catch (error) {
      if (error instanceof TemplateValidationError) return Object.values(error.errors).flat()
      throw error
    }
    return []
  }

  it("stores each cell by its key, and an emptied table as unanswered", () => {
    expect(save({ tema: "Límites", horas: 4 }).value).toEqual({ tema: "Límites", horas: 4 })
    expect(save({ tema: "Límites", horas: null }).value).toEqual({ tema: "Límites" })
    expect(save({}).value).toEqual({})
  })

  it("takes the table as the request brings it, with merged widths, choices and blank texts", async () => {
    const cell = (attrs: PhpRecord) => ({ type: "tableCell", attrs: { colspan: 1, rowspan: 1, colwidth: null }, content: [{ type: "paragraph", content: [{ type: "response", attrs }] }] })
    const options = [{ const: "o1", title: "Uno" }]
    const wide = { type: "tableCell", attrs: { colspan: 2, rowspan: 1, colwidth: [100, 120], backgroundColor: "#DBE5F1" }, content: [{ type: "paragraph", content: [{ type: "text", text: "Tema ", marks: [{ type: "bold" }] }] }] }
    const design = { type: "table", content: [{ type: "tableRow", content: [wide, cell({ kind: "una", options, value: null, id: "una" }), cell({ kind: "varias", options, value: [], id: "varias" }), cell({ kind: "lista", options: [], value: [], id: "lista" }), cell({ kind: "texto", options: [], value: "", id: "texto", format: false })] }] }
    const content = normalizeFieldDocument(space({}, design), protectedDefinition)
    const attrsOf = (document: PhpRecord) => ((document.content as PhpRecord[])[0].content as PhpRecord[])[0].attrs as PhpRecord
    const send = async (value: unknown) => {
      const request = new Request("http://localhost/x", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ value: space(value, attrsOf(content).table as PhpRecord) }) })
      const input = toRuntime(await requestInput(request)) as PhpRecord
      return attrsOf(draftDocument({ ...fieldOf(8), content }, undefined, input.value as PhpRecord, protectedDefinition))
    }

    const full = { una: "o1", varias: ["o1"], lista: ["x", "y"], texto: "hola" }
    expect(await send(full)).toEqual({ ...attrsOf(content), value: full })
    expect(await send({ texto: "" })).toEqual(attrsOf(content))
  })

  it("refuses a wrong cell with its name and a grid the template does not have", () => {
    expect(refused(() => save({ horas: 2.5 }))).toEqual(["«Horas»: Escriba un número entero desde 0."])
    expect(refused(() => save({ tema: "Límites" }, { ...table, content: (table.content as unknown[]).slice(0, 1) }))).not.toEqual([])
  })
})

describe("a draft save of a short answer or a number", () => {
  const space = (attrs: PhpRecord): PhpRecord => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Dato: " }, { type: "response", attrs: { options: [], ...attrs } }] }] })
  const protectedDefinition = { ...definition, response_policy: "protected" }
  const attempt = (template: PhpRecord, value: unknown): { value?: unknown; errors?: Record<string, string[]> } => {
    const attrs = ((template.content as PhpRecord[])[0].content as PhpRecord[])[1].attrs as PhpRecord
    try {
      const document = draftDocument({ ...fieldOf(8), content: template }, undefined, space({ ...attrs, value }), protectedDefinition)
      return { value: (((document.content as PhpRecord[])[0].content as PhpRecord[])[1].attrs as PhpRecord).value }
    } catch (error) {
      if (error instanceof TemplateValidationError) return { errors: error.errors }
      throw error
    }
  }

  it("stores a short answer in one line and refuses one with line breaks", () => {
    const short = space({ kind: "texto", value: "", singleLine: true })
    expect(attempt(short, "Laboratorio 3")).toEqual({ value: "Laboratorio 3" })
    expect(attempt(short, "Laboratorio 3\nBloque B")).toEqual({ errors: { value: ["Escriba la respuesta en una sola línea."] } })
    expect(attempt(space({ kind: "texto", value: "", format: false }), "Uno\nDos")).toEqual({ value: "Uno\nDos" })
  })

  it("stores a number, whole or with decimals, and refuses another with a Spanish message", () => {
    expect(attempt(space({ kind: "numero", value: null }), 40)).toEqual({ value: 40 })
    expect(attempt(space({ kind: "numero", value: null }), 1500)).toEqual({ value: 1500 })
    expect(attempt(space({ kind: "numero", value: null, decimals: true }), 2.75)).toEqual({ value: 2.75 })
    expect(attempt(space({ kind: "numero", value: null }), 2.75)).toEqual({ errors: { value: ["Escriba un número entero desde 0."] } })
    expect(attempt(space({ kind: "numero", value: null, decimals: true }), 1500.755)).toEqual({ errors: { value: ["Escriba un número desde 0, con hasta 2 decimales."] } })
    expect(attempt(space({ kind: "numero", value: null, required: false }), null)).toEqual({ value: null })
  })
})

describe("a draft save of a «Texto libre» answer", () => {
  const space = (value: string): PhpRecord => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", options: [], value, format: false } }] }] })
  const field = { ...fieldOf(8), content: space("") }

  it("keeps up to 3000 characters and refuses more", () => {
    expect(JSON.stringify(draftDocument(field, undefined, space("x".repeat(3000)), { ...definition, response_policy: "protected" }))).toContain("x".repeat(3000))
    let caught: unknown
    try {
      draftDocument(field, undefined, space("x".repeat(3001)), { ...definition, response_policy: "protected" })
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(TemplateValidationError)
    expect((caught as TemplateValidationError).errors).toEqual({ value: ["Escriba una respuesta de hasta 3000 caracteres."] })
  })
})
