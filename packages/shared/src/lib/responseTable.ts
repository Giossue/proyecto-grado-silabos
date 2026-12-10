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

export type RowRepeat = { id: string; name?: string; min?: number; max?: number }
export const ROW_NAME = "fila"
export const MAX_ROWS = 100

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value)

export const rowRepeat = (row: DocumentNode): RowRepeat | null => {
  const repeat = row.attrs?.repeat
  return isRecord(repeat) && typeof repeat.id === "string" && repeat.id !== "" ? (repeat as RowRepeat) : null
}

const isRows = (value: unknown): value is unknown[] => Array.isArray(value) && value.every((row) => typeof row === "object" && row !== null)

export const repeatedRows = (value: unknown, id: string): TableAnswers[] => {
  const rows = tableAnswers(value)[id]
  return isRows(rows) ? rows.map(tableAnswers) : []
}

export const rowAnswered = (row: TableAnswers): boolean => Object.keys(row).length > 0

export const tableAnswered = (value: unknown): boolean => Object.values(tableAnswers(value)).some((answer) => !isRows(answer) || answer.map(tableAnswers).some(rowAnswered))

export const leastRows = (repeat: RowRepeat): number => Math.max(1, repeat.min ?? 1)

type RowLine = { row: DocumentNode; repeat: RowRepeat | null; index: number; answers: TableAnswers }

const linesOf = (table: DocumentNode, value: unknown, rowsOf: (repeat: RowRepeat) => TableAnswers[]): RowLine[] => {
  const rows = table.content ?? []
  const sets = rows.map((row) => {
    const repeat = rowRepeat(row)
    return repeat ? rowsOf(repeat) : [tableAnswers(value)]
  })
  return rows.flatMap((row, position) => {
    const repeat = rowRepeat(row)
    const cells = (row.content ?? []).map((cell) => {
      if (repeat) return cell
      const rowspan = sets.slice(position, position + spanOf(cell, "rowspan")).reduce((sum, set) => sum + set.length, 0)
      return rowspan === spanOf(cell, "rowspan") ? cell : { ...cell, attrs: { ...cell.attrs, rowspan } }
    })
    return sets[position]!.map((answers, index) => ({ row: { ...row, content: cells }, repeat, index, answers }))
  })
}

export const teacherLines = (table: DocumentNode, value: unknown): RowLine[] =>
  linesOf(table, value, (repeat) => {
    const rows = repeatedRows(value, repeat.id)
    return Array.from({ length: Math.max(rows.length, leastRows(repeat)) }, (_, index) => rows[index] ?? {})
  })

const writtenLines = (table: DocumentNode, value: unknown): RowLine[] =>
  linesOf(table, value, (repeat) => {
    const rows = repeatedRows(value, repeat.id).filter(rowAnswered)
    return rows.length > 0 ? rows : [{}]
  })

const requiredLines = (table: DocumentNode, value: unknown): RowLine[] => teacherLines(table, value).filter(({ repeat, index, answers }) => !repeat || index < leastRows(repeat) || rowAnswered(answers))

export const answeredCells = (table: DocumentNode, value: unknown): Array<{ response: DocumentNode; answer: unknown }> =>
  linesOf(table, value, (repeat) => repeatedRows(value, repeat.id)).flatMap(({ row, answers }) => tableResponses(row).map((response) => ({ response, answer: answers[responseId(response)] ?? null })))

export const requiredCells = (table: DocumentNode, value: unknown): Array<{ response: DocumentNode; answer: unknown }> =>
  requiredLines(table, value).flatMap(({ row, answers }) => tableResponses(row).map((response) => ({ response, answer: answers[responseId(response)] ?? null })))

const filled = (node: DocumentNode, answers: TableAnswers): DocumentNode => {
  if (node.type === RESPONSE_NODE) return { ...node, attrs: { ...node.attrs, value: (answers[responseId(node)] ?? null) as never } }
  return node.content ? { ...node, content: node.content.map((child) => filled(child, answers)) } : node
}

export const filledTable = (table: DocumentNode, value: unknown): DocumentNode => ({
  ...table,
  content: writtenLines(table, value).map(({ row, answers }) => filled({ type: row.type, content: row.content }, answers)),
})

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
  const beside = at(own.row, own.column - 1)
  const left = fixedText(beside)
  if (left && beside!.rowspan <= own.rowspan) return left
  for (let row = own.row - 1; row >= 0; row--) {
    const above = fixedText(at(row, own.column))
    if (above) return above
  }
  return left
}

export const tableLines = (table: DocumentNode, value: unknown, answerOf: (response: DocumentNode) => string): string[] => {
  const written = (node: DocumentNode): string => {
    if (node.type === RESPONSE_NODE) return answerOf(node)
    return node.type === "text" ? (node.text ?? "") : (node.content ?? []).map(written).join(node.type === "paragraph" ? "" : " ")
  }
  return (filledTable(table, value).content ?? []).map((row) => (row.content ?? []).map((cell) => written(cell).replace(/\s+/g, " ").trim()).filter(Boolean).join(" | ")).filter(Boolean)
}
