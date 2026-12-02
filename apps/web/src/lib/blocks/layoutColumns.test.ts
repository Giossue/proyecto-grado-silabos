import { describe, expect, it } from "vitest"
import type { BlockDefinition } from "@silabos/shared/lib/blocks/types"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { layoutTables } from "@/lib/blocks/layoutColumns"

const head = (text: string, colspan = 1, rowspan = 1): DocumentNode => ({ type: "tableHeader", attrs: { colspan, rowspan }, content: [{ type: "paragraph", content: [{ type: "text", text }] }] })
const cell = (content: DocumentNode[]): DocumentNode => ({ type: "tableCell", content: [{ type: "paragraph", content }] })
const slot = (attrs: Record<string, string | boolean>): DocumentNode => cell([{ type: "slot", attrs }])
const definition = (rows: DocumentNode[]): BlockDefinition => ({ label: "", props: {}, value: {}, rules: [], layout: [{ type: "group", attrs: { repeat: { value: "unidades" } }, content: [{ type: "table", content: rows }] }] }) as unknown as BlockDefinition
const repeated = (cells: DocumentNode[]): DocumentNode => ({ type: "tableRow", attrs: { repeat: { value: "semanas" } }, content: cells })

describe("layoutTables", () => {
  it("toma las columnas de la fila repetida y los encabezados de las filas de encabezado justo encima", () => {
    const found = layoutTables(
      definition([
        { type: "tableRow", content: [head("Unidad"), cell([{ type: "slot", attrs: { value: "nombre" } }])] },
        { type: "tableRow", content: [head("Semana ("), head("Tema")] },
        repeated([slot({ counter: "semana" }), slot({ value: "tema" }), slot({ value: "nivel", option: "alta", mark: "✓" }), slot({}), cell([{ type: "text", text: "fijo" }])]),
      ]),
      {},
    )

    expect(Object.keys(found)).toEqual(["unidades.*.semanas"])
    const table = found["unidades.*.semanas"]!
    expect(table.columns.map((column) => column.slot)).toEqual([
      { kind: "number", counter: true },
      { kind: "value", value: "tema" },
      { kind: "value", value: "nivel", option: "alta", mark: "✓" },
      { kind: "number", counter: false },
      { kind: "text", text: "fijo" },
    ])
    expect(table.header).toEqual([
      [
        { text: "Semana (", start: 0, colSpan: 1, rowSpan: 1 },
        { text: "Tema", start: 1, colSpan: 1, rowSpan: 1 },
        { text: "", start: 2, colSpan: 1, rowSpan: 1 },
        { text: "", start: 3, colSpan: 1, rowSpan: 1 },
        { text: "", start: 4, colSpan: 1, rowSpan: 1 },
      ],
    ])
  })

  it("una columna sin encabezado en ninguna fila recibe una sola celda vacía que baja por todas", () => {
    const table = layoutTables(
      definition([
        { type: "tableRow", content: [head("Grupo", 2)] },
        { type: "tableRow", content: [head("A"), head("B")] },
        repeated([slot({ value: "a" }), slot({ value: "b" }), slot({ value: "c" })]),
      ]),
      {},
    )["unidades.*.semanas"]!

    expect(table.header).toEqual([
      [
        { text: "Grupo", start: 0, colSpan: 2, rowSpan: 1 },
        { text: "", start: 2, colSpan: 1, rowSpan: 2 },
      ],
      [
        { text: "A", start: 0, colSpan: 1, rowSpan: 1 },
        { text: "B", start: 1, colSpan: 1, rowSpan: 1 },
      ],
    ])
  })
})
