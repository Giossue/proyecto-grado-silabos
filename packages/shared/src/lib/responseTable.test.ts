import { describe, expect, it } from "vitest"
import { pendingCells, RESPONSE_KINDS, responseAnswered, responseAttrs, responseLines, responseSettingNames, TABLE_KIND, emptyResponse } from "./responseKinds"
import { cellName, filledTable, placedCells, tableResponses } from "./responseTable"
import type { DocumentNode } from "./templateDocument"

const text = (value: string, attrs: DocumentNode["attrs"] = {}): DocumentNode => ({ type: "tableCell", attrs, content: [{ type: "paragraph", content: value ? [{ type: "text", text: value }] : [] }] })
const answer = (id: string, kind = "texto", extra: Record<string, unknown> = {}): DocumentNode => ({
  type: "tableCell",
  content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind, options: [], value: null, id, ...extra } as never }] }],
})
const row = (...content: DocumentNode[]): DocumentNode => ({ type: "tableRow", content })

const unit: DocumentNode = {
  type: "table",
  content: [
    row(text("Unidad No.", { rowspan: 2 }), text("Nombre de la unidad", { colspan: 2 }), answer("nombre")),
    row(text("Resultados", { colspan: 2 }), answer("resultado", "texto", { required: false })),
    row(text("Contenidos"), text("ACD"), text("APE"), text("Evaluación")),
    row(answer("contenidos"), answer("acd", "numero", { decimals: true }), answer("ape", "numero"), answer("evaluacion")),
  ],
}
const question = (value: unknown, extra: Record<string, unknown> = {}) => responseAttrs({ type: "response", attrs: { kind: TABLE_KIND, options: [], value: value as never, table: unit as never, ...extra } })

describe("una respuesta «Tabla»", () => {
  it("es un tipo más, con su cuadrícula como ajuste y sin nada contestado al empezar", () => {
    expect(RESPONSE_KINDS[TABLE_KIND]!.label).toBe("Tabla")
    expect(responseSettingNames(TABLE_KIND)).toEqual(["required", "help", "table"])
    expect(emptyResponse(TABLE_KIND, [], { table: unit }).attrs).toEqual({ kind: "tabla", options: [], value: {}, table: unit })
    expect(emptyResponse(TABLE_KIND, [], { table: { type: "paragraph" } }).attrs).not.toHaveProperty("table")
    expect(emptyResponse("texto", [], { table: unit }).attrs).not.toHaveProperty("table")
  })

  it("está contestada cuando alguna celda lo está", () => {
    expect(responseAnswered(question({}))).toBe(false)
    expect(responseAnswered(question(null))).toBe(false)
    expect(responseAnswered(question({ acd: 0 }))).toBe(true)
  })

  it("le faltan las celdas obligatorias sin llenar, y ninguna si la pregunta es opcional", () => {
    expect(pendingCells(question({ nombre: "Fundamentos", acd: 0 })).map((cell) => cell.id)).toEqual(["contenidos", "ape", "evaluacion"])
    expect(pendingCells(question({}, { required: false }))).toEqual([])
    expect(pendingCells(responseAttrs({ type: "response", attrs: { kind: "texto", options: [], value: "" } }))).toEqual([])
  })

  it("se lee fila por fila, con cada respuesta en su celda", () => {
    expect(responseLines(question({ nombre: "Fundamentos", contenidos: "Números", acd: 12.5 }))).toEqual([
      "Unidad No. | Nombre de la unidad | Fundamentos",
      "Resultados",
      "Contenidos | ACD | APE | Evaluación",
      "Números | 12,5",
    ])
    expect(responseLines(question({}))).toEqual([])
  })
})

describe("la cuadrícula de una tabla", () => {
  it("ubica cada celda contando las combinadas", () => {
    expect(placedCells(unit).map(({ row: y, column, rowspan, colspan }) => [y, column, rowspan, colspan])).toEqual([
      [0, 0, 2, 1], [0, 1, 1, 2], [0, 3, 1, 1],
      [1, 1, 1, 2], [1, 3, 1, 1],
      [2, 0, 1, 1], [2, 1, 1, 1], [2, 2, 1, 1], [2, 3, 1, 1],
      [3, 0, 1, 1], [3, 1, 1, 1], [3, 2, 1, 1], [3, 3, 1, 1],
    ])
  })

  it("una celda se llama como el texto de su izquierda o, si no hay, el de arriba", () => {
    expect(["nombre", "resultado", "contenidos", "acd", "evaluacion", "otra"].map((id) => cellName(unit, id))).toEqual(["Nombre de la unidad", "Resultados", "Contenidos", "ACD", "Evaluación", ""])
  })

  it("pone cada respuesta en su celda sin tocar el diseño", () => {
    const before = JSON.stringify(unit)
    expect(tableResponses(filledTable(unit, { acd: 3 })).map((response) => [response.attrs!.id, response.attrs!.value])).toEqual([["nombre", null], ["resultado", null], ["contenidos", null], ["acd", 3], ["ape", null], ["evaluacion", null]])
    expect(JSON.stringify(unit)).toBe(before)
  })
})
