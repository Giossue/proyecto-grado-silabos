import { decimalComma } from "./decimalComma"
import { nodesOfType, RESPONSE_NODE, type DocumentNode } from "./templateDocument"

export const AUTO_NODE = "auto"
export const AUTO_KINDS = { suma: "Suma de la columna", fila: "Número de fila", tabla: "Número de tabla" } as const
export type AutoKind = keyof typeof AUTO_KINDS
export const SUM_GOALS: Record<string, string> = {
  horas_docencia: "Horas de docencia (ACD)",
  horas_practicas: "Horas de prácticas (APE)",
  horas_autonomas: "Horas de aprendizaje autónomo (AA)",
  horas_totales: "Total de horas",
}
export const MAX_ROWS = 100
export const MAX_TABLES = 30

export type TableAnswers = Record<string, unknown>
export type Repeat = { id: string; library?: boolean }
export type TableLine = { row: DocumentNode; repeat: Repeat | null; index: number; number: number | null; answers: TableAnswers }
export type TableCopy = { index: number; answers: TableAnswers; lines: TableLine[] }
export type SumGoal = { label: string; goal: string; used: number }
type PlacedCell = { cell: DocumentNode; row: number; column: number; rowspan: number; colspan: number }
type CellAnswer = { response: DocumentNode; answer: unknown }
type ReadRows = (answers: unknown, id: string) => TableAnswers[]

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value)
const isRows = (value: unknown): value is unknown[] => Array.isArray(value) && value.every((row) => typeof row === "object" && row !== null)

const spanOf = (cell: DocumentNode, name: "rowspan" | "colspan"): number => {
  const span = cell.attrs?.[name]
  return typeof span === "number" && Number.isInteger(span) && span > 0 ? span : 1
}

export const isTable = (value: unknown): value is DocumentNode =>
  typeof value === "object" && value !== null && (value as DocumentNode).type === "table" && Array.isArray((value as DocumentNode).content)

export const tableAnswers = (value: unknown): TableAnswers => (isRecord(value) ? value : {})

export const tableResponses = (table: DocumentNode): DocumentNode[] => nodesOfType(table, RESPONSE_NODE)

export const responseId = (response: DocumentNode): string => (typeof response.attrs?.id === "string" ? response.attrs.id : "")

export const repeatOf = (node: DocumentNode): Repeat | null => {
  const repeat = node.attrs?.repeat
  return isRecord(repeat) && typeof repeat.id === "string" && repeat.id !== "" ? (repeat as Repeat) : null
}

export const repeatedRows: ReadRows = (value, id) => {
  const rows = tableAnswers(value)[id]
  return isRows(rows) ? rows.map(tableAnswers) : []
}

export const tableAnswered = (value: unknown): boolean => Object.values(tableAnswers(value)).some((answer) => !isRows(answer) || answer.some(tableAnswered))

const orBlank = (rows: TableAnswers[]): TableAnswers[] => (rows.length > 0 ? rows : [{}])
const shownRows: ReadRows = (value, id) => orBlank(repeatedRows(value, id))
const writtenRows: ReadRows = (value, id) => orBlank(repeatedRows(value, id).filter(tableAnswered))

const linesOf = (table: DocumentNode, answers: TableAnswers, read: ReadRows): Array<Omit<TableLine, "number">> => {
  const rows = table.content ?? []
  const sets = rows.map((row) => {
    const repeat = repeatOf(row)
    return repeat ? read(answers, repeat.id) : [answers]
  })
  return rows.flatMap((row, position) => {
    const repeat = repeatOf(row)
    const cells = (row.content ?? []).map((cell) => {
      if (repeat) return cell
      const rowspan = sets.slice(position, position + spanOf(cell, "rowspan")).reduce((sum, set) => sum + set.length, 0)
      return rowspan === spanOf(cell, "rowspan") ? cell : { ...cell, attrs: { ...cell.attrs, rowspan } }
    })
    return sets[position]!.map((held, index) => ({ row: { ...row, content: cells }, repeat, index, answers: held }))
  })
}

const isNumbered = (row: DocumentNode): boolean => nodesOfType(row, AUTO_NODE).some((auto) => auto.attrs?.kind === "fila")

const copiesOf = (table: DocumentNode, value: unknown, read: ReadRows): TableCopy[] => {
  const repeat = repeatOf(table)
  let last = 0
  return (repeat ? read(value, repeat.id) : [tableAnswers(value)]).map((answers, index) => ({
    index,
    answers,
    lines: linesOf(table, answers, read).map((line) => ({ ...line, number: isNumbered(line.row) ? ++last : null })),
  }))
}

export const tableCopies = (table: DocumentNode, value: unknown): TableCopy[] => copiesOf(table, value, shownRows)

const cellsOf = (lines: TableLine[]): CellAnswer[] => lines.flatMap(({ row, answers }) => tableResponses(row).map((response) => ({ response, answer: answers[responseId(response)] ?? null })))

export const answeredCells = (table: DocumentNode, value: unknown): CellAnswer[] => copiesOf(table, value, repeatedRows).flatMap(({ lines }) => cellsOf(lines))

export const requiredCells = (table: DocumentNode, value: unknown): CellAnswer[] =>
  tableCopies(table, value)
    .filter(({ index, answers }) => index === 0 || tableAnswered(answers))
    .flatMap(({ lines }) => cellsOf(lines.filter(({ repeat, index, answers }) => !repeat || index === 0 || tableAnswered(answers))))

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

const cellAt = (cells: PlacedCell[], row: number, column: number): PlacedCell | undefined =>
  cells.find((cell) => row >= cell.row && row < cell.row + cell.rowspan && column >= cell.column && column < cell.column + cell.colspan)

const textAbove = (cells: PlacedCell[], own: PlacedCell): string => {
  for (let row = own.row - 1; row >= 0; row--) {
    const above = fixedText(cellAt(cells, row, own.column))
    if (above) return above
  }
  return ""
}

export const cellName = (table: DocumentNode, id: string): string => {
  const cells = placedCells(table)
  const own = cells.find(({ cell }) => tableResponses(cell).some((response) => responseId(response) === id))
  if (!own) return ""
  const beside = cellAt(cells, own.row, own.column - 1)
  const left = fixedText(beside)
  return left && beside!.rowspan <= own.rowspan ? left : textAbove(cells, own) || left
}

export const columnName = (table: DocumentNode, id: string): string => {
  const cells = placedCells(table)
  const own = cells.find(({ cell }) => tableResponses(cell).some((response) => responseId(response) === id))
  return own ? textAbove(cells, own) : ""
}

const numbersAbove = (cells: PlacedCell[], own: PlacedCell): Set<string> =>
  new Set(
    cells
      .filter(({ row, column, colspan }) => row < own.row && column >= own.column && column + colspan <= own.column + own.colspan)
      .flatMap(({ cell }) => tableResponses(cell).map(responseId)),
  )

const sumOf = (ids: Set<string>, copies: TableCopy[]): number | null => {
  const numbers = copies.flatMap(({ lines }) => cellsOf(lines)).flatMap(({ response, answer }) => (typeof answer === "number" && ids.has(responseId(response)) ? [answer] : []))
  return numbers.length > 0 ? Math.round(numbers.reduce((sum, number) => sum + number, 0) * 100) / 100 : null
}

export const autoText = (table: DocumentNode, auto: DocumentNode, copy: TableCopy, line: TableLine): string => {
  if (auto.attrs?.kind === "tabla") return String(copy.index + 1)
  if (auto.attrs?.kind === "fila") return String(line.number ?? "")
  const cells = placedCells(table)
  const own = cells.find(({ cell }) => nodesOfType(cell, AUTO_NODE).includes(auto))
  const sum = own ? sumOf(numbersAbove(cells, own), [copy]) : null
  return sum === null ? "" : decimalComma(sum)
}

export const sumGoals = (table: DocumentNode, value: unknown): SumGoal[] => {
  const cells = placedCells(table)
  const copies = copiesOf(table, value, writtenRows)
  return cells.flatMap((own) =>
    nodesOfType(own.cell, AUTO_NODE).flatMap(({ attrs }) =>
      attrs?.kind === "suma" && typeof attrs.goal === "string" ? [{ label: textAbove(cells, own) || (SUM_GOALS[attrs.goal] ?? ""), goal: attrs.goal, used: sumOf(numbersAbove(cells, own), copies) ?? 0 }] : [],
    ),
  )
}

export const filledAutos = (node: DocumentNode, textOfAuto: (auto: DocumentNode) => string): DocumentNode[] => {
  if (node.type === AUTO_NODE) {
    const text = textOfAuto(node)
    return text ? [{ type: "text", text, ...(node.marks ? { marks: node.marks } : {}) }] : []
  }
  return [node.content ? { ...node, content: node.content.flatMap((child) => filledAutos(child, textOfAuto)) } : node]
}

const filled = (node: DocumentNode, answers: TableAnswers): DocumentNode => {
  if (node.type === RESPONSE_NODE) return { ...node, attrs: { ...node.attrs, value: (answers[responseId(node)] ?? null) as never } }
  return node.content ? { ...node, content: node.content.map((child) => filled(child, answers)) } : node
}

const withoutRepeat = ({ attrs, ...node }: DocumentNode): DocumentNode => {
  if (!attrs) return node
  const { repeat: _repeat, ...others } = attrs
  void _repeat
  return Object.keys(others).length > 0 ? { ...node, attrs: others } : node
}

export const filledTables = (table: DocumentNode, value: unknown): DocumentNode[] =>
  copiesOf(table, value, writtenRows).flatMap((copy) => [
    ...(copy.index > 0 ? [{ type: "paragraph" }] : []),
    {
      ...withoutRepeat(table),
      content: copy.lines.flatMap((line) => filledAutos(filled(withoutRepeat(line.row), line.answers), (auto) => autoText(table, auto, copy, line))),
    },
  ])

export const tableLines = (table: DocumentNode, value: unknown, answerOf: (response: DocumentNode) => string): string[] => {
  const written = (node: DocumentNode): string => {
    if (node.type === RESPONSE_NODE) return answerOf(node)
    return node.type === "text" ? (node.text ?? "") : (node.content ?? []).map(written).join(node.type === "paragraph" ? "" : " ")
  }
  return filledTables(table, value)
    .flatMap(({ content }) => content ?? [])
    .map((row) => (row.content ?? []).map((cell) => written(cell).replace(/\s+/g, " ").trim()).filter(Boolean).join(" | "))
    .filter(Boolean)
}
