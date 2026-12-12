import { describe, expect, it } from "vitest"
import { gridCells, withCellAligns, withoutCellAligns } from "./tableAlignment"
import type { DocumentNode } from "./templateDocument"

const text = (value: string, attrs: DocumentNode["attrs"] = {}): DocumentNode => ({ type: "tableHeader", attrs, content: [{ type: "paragraph", content: [{ type: "text", text: value }] }] })
const answer = (id: string, attrs: DocumentNode["attrs"] = {}): DocumentNode => ({ type: "tableCell", attrs, content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", options: [], value: null, id } as never }] }] })
const row = (...content: DocumentNode[]): DocumentNode => ({ type: "tableRow", content })

const grid: DocumentNode = {
  type: "table",
  content: [
    row(text("Unidad", { rowspan: 2, textAlign: "center" }), text("Nombre", { colspan: 2, backgroundColor: "#C3D4EA" }), answer("nombre", { textAlign: "justify" })),
    row(text("Resultados", { colspan: 2, textAlign: "left" }), answer("resultado", { textAlign: "right", colwidth: [120] })),
  ],
}

describe("alineación de las celdas de la cuadrícula", () => {
  it("lists each cell with its place, its first answer and its alignment, left being none", () => {
    expect(gridCells(grid)).toEqual([
      { row: 0, column: 0, rowspan: 2, colspan: 1, response: null, align: "center" },
      { row: 0, column: 1, rowspan: 1, colspan: 2, response: null, align: null },
      { row: 0, column: 3, rowspan: 1, colspan: 1, response: "nombre", align: "justify" },
      { row: 1, column: 1, rowspan: 1, colspan: 2, response: null, align: null },
      { row: 1, column: 3, rowspan: 1, colspan: 1, response: "resultado", align: "right" },
    ])
  })

  it("aligns a cell with an answer by its answer and one of fixed text by its place, keeping the rest of the cell", () => {
    const aligned = withCellAligns(grid, [
      { row: 9, column: 9, rowspan: 1, colspan: 1, response: "resultado", align: "center" },
      { row: 0, column: 1, rowspan: 1, colspan: 2, response: null, align: "right" },
      { row: 0, column: 0, rowspan: 2, colspan: 1, response: null, align: null },
    ])

    expect(gridCells(aligned).map(({ align }) => align)).toEqual([null, "right", "justify", null, "center"])
    expect(aligned.content![0]!.content![0]!.attrs).toEqual({ rowspan: 2 })
    expect(aligned.content![0]!.content![1]!.attrs).toEqual({ colspan: 2, backgroundColor: "#C3D4EA", textAlign: "right" })
    expect(aligned.content![1]!.content![1]!.attrs).toEqual({ textAlign: "center", colwidth: [120] })
    expect(aligned.content![1]!.content![1]!.content).toEqual(grid.content![1]!.content![1]!.content)
    expect(gridCells(grid).map(({ align }) => align)).toEqual(["center", null, "justify", null, "right"])
  })

  it("leaves alone a fixed text cell whose span differs, and a cell whose answer is not the one given", () => {
    const aligned = withCellAligns(grid, [
      { row: 0, column: 1, rowspan: 1, colspan: 1, response: null, align: "right" },
      { row: 0, column: 3, rowspan: 1, colspan: 1, response: null, align: "center" },
      { row: 1, column: 3, rowspan: 1, colspan: 1, response: "otra", align: "center" },
    ])

    expect(gridCells(aligned)).toEqual(gridCells(grid))
  })

  it("takes the alignment out of every cell to compare grids", () => {
    const plain = withoutCellAligns(grid)

    expect(gridCells(plain).map(({ align }) => align)).toEqual([null, null, null, null, null])
    expect(plain.content![0]!.content![1]!.attrs).toEqual({ colspan: 2, backgroundColor: "#C3D4EA" })
    expect(plain.content![0]!.content![0]!.attrs).toEqual({ rowspan: 2 })
    expect(withoutCellAligns(withCellAligns(grid, [{ row: 0, column: 1, rowspan: 1, colspan: 2, response: null, align: "center" }]))).toEqual(plain)
    expect(withoutCellAligns({ type: "table", content: [row({ type: "tableCell", attrs: { textAlign: "center" }, content: [] })] })).toStrictEqual({ type: "table", content: [row({ type: "tableCell", content: [] })] })
  })
})
