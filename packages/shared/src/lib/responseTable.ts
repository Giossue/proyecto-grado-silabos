import { nodesOfType, RESPONSE_NODE, type DocumentNode } from "./templateDocument"

export type TableAnswers = Record<string, unknown>
type PlacedCell = { cell: DocumentNode; row: number; column: number; rowspan: number; colspan: number }

const spanOf = (cell: DocumentNode, name: "rowspan" | "colspan"): number => {
  const span = cell.attrs?.[name]
  return typeof span === "number" && Number.isInteger(span) && span > 0 ? span : 1
}

export const isTable = (value: unknown): value is DocumentNode =>
  typeof value === "object" && value !== null && (value as DocumentNode).type === "table" && Array.isArray((value as DocumentNode).content)

export const tableAnswers = (value: unknown): TableAnswers => (typeof value === "object" && value !== null && !Array.isArray(value) ? (value as TableAnswers) : {})

export const tableResponses = (table: DocumentNode): DocumentNode[] => nodesOfType(table, RESPONSE_NODE)

export const responseId = (response: DocumentNode): string => (typeof response.attrs?.id === "string" ? response.attrs.id : "")

const filled = (node: DocumentNode, answers: TableAnswers): DocumentNode => {
  if (node.type === RESPONSE_NODE) return { ...node, attrs: { ...node.attrs, value: (answers[responseId(node)] ?? null) as never } }
  return node.content ? { ...node, content: node.content.map((child) => filled(child, answers)) } : node
}

export const filledTable = (table: DocumentNode, value: unknown): DocumentNode => filled(table, tableAnswers(value))

export const placedCells = (table: DocumentNode): PlacedCell[] => {
  const taken = new Set<string>()
  const placed: PlacedCell[] = []
  ;(table.content ?? []).forEach((line, row) => {
    let column = 0
    for (const cell of line.content ?? []) {
      while (taken.has(`${row}:${column}`)) column++
      const rowspan = spanOf(cell, "rowspan")
      const colspan = spanOf(cell, "colspan")
      for (let y = row; y < row + rowspan; y++) for (let x = column; x < column + colspan; x++) taken.add(`${y}:${x}`)
      placed.push({ cell, row, column, rowspan, colspan })
      column += colspan
    }
  })
  return placed
}

const textOf = (node: DocumentNode): string => (node.type === "text" ? (node.text ?? "") : (node.content ?? []).map(textOf).join(node.type === "paragraph" ? "" : " "))

const fixedText = (cell: PlacedCell | undefined): string => (cell && tableResponses(cell.cell).length === 0 ? textOf(cell.cell).replace(/\s+/g, " ").trim() : "")

export const cellName = (table: DocumentNode, id: string): string => {
  const cells = placedCells(table)
  const own = cells.find(({ cell }) => tableResponses(cell).some((response) => responseId(response) === id))
  if (!own) return ""
  const at = (row: number, column: number): PlacedCell | undefined =>
    cells.find((cell) => row >= cell.row && row < cell.row + cell.rowspan && column >= cell.column && column < cell.column + cell.colspan)
  const left = fixedText(at(own.row, own.column - 1))
  if (left) return left
  for (let row = own.row - 1; row >= 0; row--) {
    const above = fixedText(at(row, own.column))
    if (above) return above
  }
  return ""
}

export const tableLines = (table: DocumentNode, value: unknown, answerOf: (response: DocumentNode) => string): string[] => {
  const written = (node: DocumentNode): string => {
    if (node.type === RESPONSE_NODE) return answerOf(node)
    return node.type === "text" ? (node.text ?? "") : (node.content ?? []).map(written).join(node.type === "paragraph" ? "" : " ")
  }
  return (filledTable(table, value).content ?? []).map((row) => (row.content ?? []).map((cell) => written(cell).replace(/\s+/g, " ").trim()).filter(Boolean).join(" | ")).filter(Boolean)
}
