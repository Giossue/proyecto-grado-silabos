// @vitest-environment node
import { describe, expect, it } from "vitest"
import { templateFormSchema } from "@silabos/shared/schemas/templateForm"
import { templateFields, type TemplateField } from "../configuration/templatePresentation"
import { defineBlock } from "../configuration/blockDefinition"
import { buildTable, designWithKeys } from "../configuration/repeatableTable"
import type { TemplateDefinition } from "../configuration/templateRuntime"
import { aiReadableFields, aiReadableQuestions, holdsDisabilityData } from "./readableFields"
import { officialTemplate } from "./testing"

const template = officialTemplate()
const fields = templateFields(template)
const definition = template.definition
const byKey = (key: string): TemplateField => fields.find((field) => field.key === key)!
const keys = (found: TemplateField[]) => found.map((field) => field.key)
const everyKey = new Set(fields.map((field) => field.key))
const paragraph = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Texto" }] }] }
const identificationBlock = { type: "documentBlock", attrs: { kind: "identificacion", props: [], value: [] } }

describe("AI-readable fields", () => {
  it("reads no field without an explicit permission", () => {
    expect(aiReadableFields(definition, fields, new Set())).toEqual([])
    expect(keys(aiReadableFields(definition, fields, new Set(["descripcion"])))).toEqual(["descripcion"])
  })

  it("ignores a permission for a field that is not in the template", () => {
    expect(aiReadableFields(definition, fields, new Set(["campo_retirado"]))).toEqual([])
  })

  it("never reads the field that holds the identification table, even with a permission", () => {
    expect(holdsDisabilityData(byKey("asignatura").content, definition)).toBe(true)
    expect(keys(aiReadableFields(definition, fields, everyKey))).not.toContain("asignatura")
  })

  it("stops reading an enabled field as soon as its content gains the identification table, also inside a table", () => {
    const description = byKey("descripcion")
    const gained = { ...description, content: { type: "doc", content: [{ type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [identificationBlock] }] }] }] } }

    expect(keys(aiReadableFields(definition, [description], new Set(["descripcion"])))).toEqual(["descripcion"])
    expect(aiReadableFields(definition, [gained], new Set(["descripcion"]))).toEqual([])
  })

  it("blocks a fixed table the admin builds from scratch with disability questions, and keeps reading one without them", () => {
    const variables = Object.keys(definition.variables)
    const fixed = (label: string, title: string) =>
      defineBlock("apoyos", buildTable(designWithKeys({ kind: "apoyos", label, shape: "fixed", questions: [{ key: "pregunta_1", title, type: "choice", options: [{ label: "Sí" }, { label: "No" }] }], tables: [{ when: null, rows: [{ cells: [{ question: "pregunta_1" }] }] }] })), variables)
    const asking = fixed("Apoyos", "Estudiantes con discapacidad")
    const plain = fixed("Apoyos", "Usa laboratorio")
    const holding = { type: "doc", content: [{ type: "documentBlock", attrs: { kind: "apoyos", props: [], value: { preguntas: {} } } }] }
    const field = { ...byKey("descripcion"), content: holding }

    expect(asking.value).toMatchObject({ preguntas: { type: "object" } })
    expect(aiReadableFields({ ...definition, blocks: { ...definition.blocks, apoyos: asking } } as TemplateDefinition, [field], new Set(["descripcion"]))).toEqual([])
    expect(holdsDisabilityData(holding, { ...definition, blocks: { ...definition.blocks, apoyos: plain } } as TemplateDefinition)).toBe(false)
  })

  it("blocks a renamed table that still asks for disability data, stored disability values and tables it cannot identify", () => {
    const renamed = { ...definition, blocks: { ...definition.blocks, datos_generales: definition.blocks.identificacion, apoyos: { label: "Apoyos", value: { tipo: { type: "string", title: "Tipo de discapacidad" } } } } } as TemplateDefinition
    const holding = (kind: string, value: unknown = []) => ({ type: "doc", content: [{ type: "documentBlock", attrs: { kind, props: [], value } }] })

    expect(holdsDisabilityData(holding("datos_generales"), renamed)).toBe(true)
    expect(holdsDisabilityData(holding("apoyos"), renamed)).toBe(true)
    expect(holdsDisabilityData(holding("bibliografia", { disability: { answer: "si" } }), definition)).toBe(true)
    expect(holdsDisabilityData(holding("tabla_desconocida"), definition)).toBe(true)
    expect(holdsDisabilityData(holding("bibliografia"), definition)).toBe(false)
    expect(holdsDisabilityData(holding("unidades"), definition)).toBe(false)
    expect(holdsDisabilityData(paragraph, definition)).toBe(false)
    expect(holdsDisabilityData(null, definition)).toBe(false)
  })

  it("never reads a field nobody fills", () => {
    const fixed = byKey("indicadores_evaluacion")

    expect(fixed.responsible).toBe("institucional")
    expect(aiReadableFields(definition, [fixed], everyKey)).toEqual([])
  })
})

describe("the questions of the form the AI may read", () => {
  const question = (clave: string, rest: object = {}) => ({ clave, nombre: "Pregunta", tipo: "corta", obligatoria: false, ...rest })
  const section = (clave: string, preguntas: object[], rest: object = {}) => ({ clave, titulo: "Datos", preguntas, ...rest })
  const readableIn = (...secciones: object[]) => [...aiReadableQuestions(templateFormSchema.parse({ secciones }))]
  const readable = (...preguntas: object[]) => readableIn(section("datos", preguntas))

  it("are all of a section, unless Administration turned the section off", () => {
    expect(readableIn(section("datos", [question("tema")]), section("notas", [question("privado")], { ia_puede_leer: false }), section("cierre", [question("resumen")], { ia_puede_leer: true }))).toEqual(["tema", "resumen"])
  })

  it("never include one that asks about disability in its key, its name, its help, its options or its table", () => {
    const table = { type: "table", content: [{ type: "tableRow", content: [
      { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "Estudiantes con DISCAPACIDAD" }] }] },
      { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", options: [], value: "", id: "r_1" } }] }] },
    ] }] }

    expect(
      readable(
        question("discapacidad"),
        question("apoyo", { nombre: "Estudiantes con discapacidad" }),
        question("ajuste", { ayuda: "Apoyos para estudiantes con discapacidad" }),
        question("grupo", { tipo: "opciones", ajustes: { opciones: ["Ninguno", "Con discapacidad"] } }),
        question("cuadro", { tipo: "tabla", ajustes: { cuadricula: table } }),
        question("tema"),
      ),
    ).toEqual(["tema"])
  })

  it("never include one that is only shown because of the answer about disability", () => {
    const shown = (pregunta: string) => ({ mostrar_si: { pregunta, opciones: ["Sí"] } })
    const choice = { tipo: "opciones", ajustes: { opciones: ["Sí", "No"] } }

    expect(
      readable(
        question("discapacidad", choice),
        question("detalle", { nombre: "Breve descripción", ...choice, ...shown("discapacidad") }),
        question("apoyo", { nombre: "Apoyo que recibe", ...shown("detalle") }),
        question("practicas", choice),
        question("laboratorio", shown("practicas")),
      ),
    ).toEqual(["practicas", "laboratorio"])
  })
})
