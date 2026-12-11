import { describe, expect, it } from "vitest"
import { pendingCells, responseAttrs, responseLines, TABLE_KIND } from "./responseKinds"
import { filledTables, tableAnswered, tableCopies } from "./responseTable"
import { printedTable } from "./sheetTable"
import { joinedBelow, joinedCells, joinedText, JOINED, keptJoins, rowJoined, rowSeparated, withoutRow } from "./tableJoins"
import type { DocumentNode } from "./templateDocument"

const text = (value: string): DocumentNode => ({ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: value }] }] })
const cell = (id: string, extra: Record<string, unknown> = {}): DocumentNode => ({ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", options: [], value: null, id, ...extra } as never }] }] })
const row = (...content: DocumentNode[]): DocumentNode => ({ type: "tableRow", content })
const perfil = cell("perfil", { joinable: true })
const line: DocumentNode = { ...row(cell("resultado"), perfil), attrs: { repeat: { id: "fila" } } }
const table: DocumentNode = { type: "table", content: [row(text("Resultado"), text("Perfil")), line] }
const attrsOf = (value: unknown) => responseAttrs({ type: "response", attrs: { kind: TABLE_KIND, options: [], value: value as never, table: table as never } })
const joined = (resultado: string, extra: Record<string, unknown> = {}) => ({ resultado, [JOINED]: ["perfil"], ...extra })

describe("una celda unida con la de arriba", () => {
  it("vale solo en una fila que se repite, desde la segunda, si la plantilla lo deja y no tiene nada escrito", () => {
    const ids = (value: unknown, design = table) => tableCopies(design, value)[0]!.lines.map(joinedCells)
    expect(ids({ fila: [joined("A", { perfil: "Crear" }), joined("B"), joined("C", { perfil: "Propio" })] })).toEqual([[], [], ["perfil"], []])
    const closed: DocumentNode = { ...table, content: [table.content![0]!, { ...line, content: [cell("resultado"), cell("perfil")] }] }
    expect(ids({ fila: [{}, joined("B")] }, closed)).toEqual([[], [], []])
    expect(ids({ fila: [{}, { resultado: "B", [JOINED]: "perfil" }] })).toEqual([[], [], []])
  })

  it("no cuenta como una respuesta y no falta, mientras la de arriba esté", () => {
    expect(tableAnswered({ [JOINED]: ["perfil"] })).toBe(false)
    const missing = (rows: unknown[]) => pendingCells(attrsOf({ fila: rows })).map(({ id }) => id)
    expect(missing([{ resultado: "A", perfil: "Crear" }, joined("B")])).toEqual([])
    expect(missing([{ resultado: "A" }, joined("B")])).toEqual(["perfil"])
    expect(missing([{ resultado: "A", perfil: "Crear" }, {}, joined("C")])).toEqual(["perfil"])
  })

  it("se junta con lo escrito arriba, y al separarla lo escrito se queda arriba", () => {
    const rows = [{ resultado: "A", perfil: "Crear" }, { resultado: "B", perfil: "Innovar" }, joined("C")]
    const response = perfil.content![0]!.content![0]!
    expect(joinedText(rows, 1, response)).toBe("Crear\nInnovar")
    expect(joinedText(rows, 1, { ...response, attrs: { ...response.attrs, singleLine: true } })).toBe("Crear Innovar")
    const all = rowJoined(rows, 1, response)
    expect(all).toEqual([{ resultado: "A", perfil: "Crear\nInnovar" }, joined("B"), joined("C")])
    expect(rowSeparated(all, 0, response)).toEqual([{ resultado: "A", perfil: "Crear\nInnovar" }, { resultado: "B" }, { resultado: "C" }])
    expect(rowJoined([{}, {}], 1, response)).toEqual([{}, { [JOINED]: ["perfil"] }])
  })

  it("al quitar la fila de arriba, lo escrito pasa a la siguiente", () => {
    const rows = [{ resultado: "A", perfil: "Crear" }, joined("B"), joined("C")]
    expect(withoutRow(rows, 0)).toEqual([{ resultado: "B", perfil: "Crear" }, joined("C")])
    expect(withoutRow(rows, 1)).toEqual([rows[0], joined("C")])
    expect(withoutRow(rows, 2)).toEqual(rows.slice(0, 2))
    expect(withoutRow([{ resultado: "A" }, { resultado: "B", perfil: "Crear" }], 0)).toEqual([{ resultado: "B", perfil: "Crear" }])
  })

  it("se imprime combinada", () => {
    const value = { fila: [{ resultado: "A", perfil: "Crear" }, joined("B"), joined("C"), { resultado: "D", perfil: "Innovar" }] }
    const lines = tableCopies(table, value)[0]!.lines
    expect(lines.map((_, index) => joinedBelow(lines, index, "perfil"))).toEqual([0, 2, 1, 0, 0])
    const rows = filledTables(table, value)[0]!.content!
    expect(rows.map(({ content }) => content!.length)).toEqual([2, 2, 1, 1, 2])
    expect(rows[1]!.content![1]!.attrs).toEqual({ rowspan: 3 })
    expect(responseLines(attrsOf(value))).toEqual(["Resultado | Perfil", "A | Crear", "B", "C", "D | Innovar"])
    expect(printedTable(table, value)[0]!.unidas).toEqual({ perfil: [1, 2] })
    expect(printedTable(table, { fila: [{ resultado: "A" }] })[0]).not.toHaveProperty("unidas")
  })

  it("una fila en blanco no se imprime y no le pasa su unión a la de arriba", () => {
    const blank = { fila: [{ resultado: "A", perfil: "Crear" }, {}, joined("C")] }
    expect(printedTable(table, blank)[0]).toEqual({ celdas: {}, filas: { fila: [{ resultado: "A", perfil: "Crear" }, { resultado: "C", perfil: "" }] } })
    const between = { fila: [{ resultado: "A", perfil: "Crear" }, { [JOINED]: ["perfil"] }, joined("C")] }
    expect(printedTable(table, between)[0]!.unidas).toEqual({ perfil: [1] })
  })

  it("se guarda solo si es de una celda que se puede unir", () => {
    expect(keptJoins(line, { [JOINED]: ["perfil", "resultado", "otra", 3] })).toEqual({ [JOINED]: ["perfil"] })
    expect(keptJoins(line, { resultado: "A" })).toEqual({})
    expect(keptJoins(line, { [JOINED]: "perfil" })).toEqual({})
  })
})
