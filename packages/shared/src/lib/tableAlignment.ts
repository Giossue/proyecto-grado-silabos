import { placedCells, responseId, tableResponses, type PlacedCell } from "./tableGrid"
import type { DocumentNode } from "./templateDocument"

export const CELL_ALIGNS = ["center", "right", "justify"] as const
export type CellAlign = (typeof CELL_ALIGNS)[number]
export type GridCell = { row: number; column: number; rowspan: number; colspan: number; response: string | null; align: CellAlign | null }
export type CellPlace = Pick<GridCell, "row" | "column" | "rowspan" | "colspan">

const CELLS = new Set(["tableCell", "tableHeader"])

export const isCellAlign = (value: unknown): value is CellAlign => CELL_ALIGNS.includes(value as CellAlign)

const alignOf = (cell: DocumentNode): CellAlign | null => (isCellAlign(cell.attrs?.textAlign) ? cell.attrs.textAlign : null)

const responsesIn = (cell: DocumentNode): string[] => tableResponses(cell).map(responseId).filter((id) => id !== "")

export const samePlace = (left: CellPlace, right: CellPlace): boolean => left.row === right.row && left.column === right.column && left.rowspan === right.rowspan && left.colspan === right.colspan

export const gridCells = (grid: DocumentNode): GridCell[] =>
  placedCells(grid).map(({ cell, row, column, rowspan, colspan }) => ({ row, column, rowspan, colspan, response: responsesIn(cell)[0] ?? null, align: alignOf(cell) }))

const aligned = ({ attrs: held, ...cell }: DocumentNode, align: CellAlign | null): DocumentNode => {
  const { textAlign: _textAlign, ...attrs } = held ?? {}
  void _textAlign
  const kept = align === null ? attrs : { ...attrs, textAlign: align }
  return Object.keys(kept).length > 0 ? { ...cell, attrs: kept } : cell
}

const changeFor = (placed: PlacedCell, changes: GridCell[]): GridCell | undefined => {
  const responses = responsesIn(placed.cell)
  return responses.length > 0 ? changes.find(({ response }) => response !== null && responses.includes(response)) : changes.find((change) => change.response === null && samePlace(change, placed))
}

export const withCellAligns = (grid: DocumentNode, changes: GridCell[]): DocumentNode => {
  const placed = new Map(placedCells(grid).map((cell) => [cell.cell, cell]))
  return {
    ...grid,
    content: (grid.content ?? []).map((line) => ({
      ...line,
      content: (line.content ?? []).map((cell) => {
        const change = placed.has(cell) ? changeFor(placed.get(cell)!, changes) : undefined
        return change === undefined ? cell : aligned(cell, change.align)
      }),
    })),
  }
}

export const withoutCellAligns = (node: DocumentNode): DocumentNode => {
  const plain = CELLS.has(node.type) && node.attrs !== undefined && "textAlign" in node.attrs ? aligned(node, null) : node
  return plain.content === undefined ? plain : { ...plain, content: plain.content.map(withoutCellAligns) }
}
