import { decimalComma } from "./decimalComma"
import { formulaAutos, sumCells } from "./tableFormula"
import { AUTO_NODE, isMark, marksWith, placedCells, responseId, spanOf, tableResponses, type PlacedCell } from "./tableGrid"
import { joinedBelow, joinedCells, joinHead, joinId, JOINED, withoutRow } from "./tableJoins"
import { nodesOfType, RESPONSE_NODE, type DocumentNode } from "./templateDocument"

export { AUTO_KINDS, AUTO_NODE, isMark, isTable, MARK_DISPLAY, MARK_OPTION, marksWith, placedCells, responseId, tableResponses, type AutoKind } from "./tableGrid"

export const MAX_ROWS = 100
export const MAX_TABLES = 30

export type TableAnswers = Record<string, unknown>
export type Repeat = { id: string; library?: boolean }
export type TableLine = { row: DocumentNode; position: number; repeat: Repeat | null; index: number; number: number | null; answers: TableAnswers }
export type TableCopy = { index: number; answers: TableAnswers; lines: TableLine[] }
export type CellAnswer = { line: TableLine; response: DocumentNode; answer: unknown }
type ReadRows = (answers: unknown, id: string) => TableAnswers[]

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value)
const isRows = (value: unknown): value is unknown[] => Array.isArray(value) && value.every((row) => typeof row === "object" && row !== null)

export const tableAnswers = (value: unknown): TableAnswers => (isRecord(value) ? value : {})

export const repeatOf = (node: DocumentNode): Repeat | null => {
  const repeat = node.attrs?.repeat
  return isRecord(repeat) && typeof repeat.id === "string" && repeat.id !== "" ? (repeat as Repeat) : null
}

export const repeatedRows: ReadRows = (value, id) => {
  const rows = tableAnswers(value)[id]
  return isRows(rows) ? rows.map(tableAnswers) : []
}

export const tableAnswered = (value: unknown): boolean => Object.entries(tableAnswers(value)).some(([id, answer]) => id !== JOINED && (!isRows(answer) || answer.some(tableAnswered)))

const orBlank = (rows: TableAnswers[]): TableAnswers[] => (rows.length > 0 ? rows : [{}])
const shownRows: ReadRows = (value, id) => orBlank(repeatedRows(value, id))
const writtenRows: ReadRows = (value, id) => {
  const rows = repeatedRows(value, id)
  return orBlank(rows.reduceRight((kept, row, index) => (tableAnswered(row) ? kept : withoutRow(kept, index)), rows))
}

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
    return sets[position]!.map((held, index) => ({ row: { ...row, content: cells }, position, repeat, index, answers: held }))
  })
}

const isNumbered = (row: DocumentNode): boolean => nodesOfType(row, AUTO_NODE).some((auto) => auto.attrs?.kind === "numero")

const copiesOf = (table: DocumentNode, value: unknown, read: ReadRows): TableCopy[] => {
  const repeat = repeatOf(table)
  let last = 0
  return (repeat ? read(value, repeat.id) : [tableAnswers(value)]).map((answers, index) => ({
    index,
    answers,
    lines: linesOf(table, answers, read).map((line) => ({ ...line, number: line.repeat && isNumbered(line.row) ? ++last : null })),
  }))
}

export const tableCopies = (table: DocumentNode, value: unknown): TableCopy[] => copiesOf(table, value, shownRows)

const cellsOf = (lines: TableLine[]): CellAnswer[] => lines.flatMap((line) => tableResponses(line.row).map((response) => ({ line, response, answer: line.answers[responseId(response)] ?? null })))

export const answeredCells = (table: DocumentNode, value: unknown): CellAnswer[] => copiesOf(table, value, repeatedRows).flatMap(({ lines }) => cellsOf(lines))

const markedCells = (line: TableLine): CellAnswer[] =>
  cellsOf([line]).map((cell) => {
    if (!isMark(cell.response)) return cell
    const marked = marksWith(line.row, responseId(cell.response)).map((id) => line.answers[id] ?? null)
    return { ...cell, answer: marked.find((answer) => answer !== null) ?? null }
  })

export const requiredCells = (copies: TableCopy[], blankCopies = false): CellAnswer[] =>
  copies
    .filter(({ index, answers }) => blankCopies || index === 0 || tableAnswered(answers))
    .flatMap(({ lines }) => {
      const asked = lines.filter(({ repeat, index, answers }) => !repeat || index === 0 || tableAnswered(answers))
      const answeredAbove = (line: TableLine, id: string): boolean => joinedCells(line).includes(id) && asked.includes(joinHead(lines, line, id))
      return asked.flatMap((line) => markedCells(line).filter(({ response }) => !answeredAbove(line, responseId(response))))
    })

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

export const numberedColumns = (table: DocumentNode): string[] => {
  const rows = table.content ?? []
  const cells = placedCells(table)
  return cells.filter(({ cell, row }) => rows[row] !== undefined && repeatOf(rows[row]) !== null && nodesOfType(cell, AUTO_NODE).some((auto) => auto.attrs?.kind === "numero")).map((own) => textAbove(cells, own))
}

const sumValue = (cells: PlacedCell[], own: PlacedCell, copy: TableCopy, line: TableLine, seen: PlacedCell[] = []): number | null => {
  const numbers = sumCells(cells, own).flatMap((target) => {
    const lines = target.row === own.row ? [line] : copy.lines.filter(({ position }) => position === target.row)
    return lines.flatMap((other) => {
      const answers = tableResponses(target.cell).map((response) => other.answers[responseId(response)])
      const sums = formulaAutos(target.cell).length > 0 && !seen.includes(target) ? [sumValue(cells, target, copy, other, [...seen, own])] : []
      return [...answers, ...sums].filter((number) => typeof number === "number")
    })
  })
  return numbers.length > 0 ? Math.round(numbers.reduce((sum, number) => sum + number, 0) * 100) / 100 : null
}

export const autoText = (table: DocumentNode, auto: DocumentNode, copy: TableCopy, line: TableLine): string => {
  if (auto.attrs?.kind === "numero") return String(line.number ?? copy.index + 1)
  const cells = placedCells(table)
  const own = cells.find(({ cell }) => nodesOfType(cell, AUTO_NODE).includes(auto))
  const sum = own ? sumValue(cells, own, copy, line) : null
  return sum === null ? "" : decimalComma(sum)
}

export const CHECK_OPS = ["igual", "al_menos", "como_maximo"] as const
export type CheckOp = (typeof CHECK_OPS)[number]
export type CheckTarget = { kind: "numero"; value: number } | { kind: "dato"; key: string } | { kind: "celda"; id: string }
export type CellCheck = { op: CheckOp; target: CheckTarget; shown: boolean }
export type TableCheck = { label: string; op: CheckOp; used: number; target: number | null; shown: boolean; met: boolean | null }

const isCheckTarget = (value: unknown): value is CheckTarget =>
  isRecord(value) &&
  ((value.kind === "numero" && typeof value.value === "number" && Number.isFinite(value.value)) ||
    (value.kind === "dato" && typeof value.key === "string" && value.key !== "") ||
    (value.kind === "celda" && typeof value.id === "string" && value.id !== ""))

export const cellCheck = (attrs: DocumentNode["attrs"]): CellCheck | null => {
  const check = attrs?.check
  if (isRecord(check) && CHECK_OPS.some((op) => op === check.op) && isCheckTarget(check.target)) return { op: check.op as CheckOp, target: check.target, shown: check.shown === true }
  const goal = typeof attrs?.goal === "string" ? attrs.goal.trim() : ""
  return goal === "" ? null : { op: "igual", target: { kind: "dato", key: goal }, shown: true }
}

const rounded = (numbers: number[]): number => Math.round(numbers.reduce((sum, number) => sum + number, 0) * 100) / 100

const cellTotal = (cells: PlacedCell[], own: PlacedCell, copies: TableCopy[]): number =>
  rounded(
    copies.flatMap((copy) =>
      copy.lines
        .filter(({ position }) => position === own.row)
        .flatMap((line) => [
          ...tableResponses(own.cell).map((response) => line.answers[responseId(response)]).filter((number): number is number => typeof number === "number"),
          ...(formulaAutos(own.cell).length > 0 ? [sumValue(cells, own, copy, line) ?? 0] : []),
        ]),
    ),
  )

const cellOf = (cells: PlacedCell[], id: string): PlacedCell | undefined =>
  cells.find(({ cell }) => tableResponses(cell).some((response) => responseId(response) === id) || formulaAutos(cell).some((auto) => auto.attrs?.id === id))

const datumNumber = (text: string | undefined): number | null => {
  const written = (text ?? "").trim().replace(",", ".")
  const number = Number(written)
  return written === "" || Number.isNaN(number) ? null : number
}

const targetValue = (target: CheckTarget, cells: PlacedCell[], copies: TableCopy[], variables: Record<string, string>): number | null => {
  if (target.kind === "numero") return target.value
  if (target.kind === "dato") return datumNumber(variables[target.key])
  const other = cellOf(cells, target.id)
  return other ? cellTotal(cells, other, copies) : null
}

export const checkMet = (op: CheckOp, used: number, target: number): boolean =>
  op === "igual" ? Math.abs(used - target) <= 0.001 : op === "al_menos" ? used >= target - 0.001 : used <= target + 0.001

export const checkText = ({ label, op, used, target }: TableCheck): string => {
  if (target === null) return `${label} ${decimalComma(used)}`
  if (op === "igual") return `${label} ${decimalComma(used)} de ${decimalComma(target)}`
  return `${label} ${decimalComma(used)}, ${op === "al_menos" ? "mínimo" : "máximo"} ${decimalComma(target)}`
}

export const tableChecks = (table: DocumentNode, value: unknown, variables: Record<string, string>): TableCheck[] => {
  const cells = placedCells(table)
  const copies = copiesOf(table, value, writtenRows)
  return cells.flatMap((own) =>
    formulaAutos(own.cell).flatMap(({ attrs }) => {
      const check = cellCheck(attrs)
      if (check === null) return []
      const used = cellTotal(cells, own, copies)
      const target = targetValue(check.target, cells, copies, variables)
      return [{ label: textAbove(cells, own), op: check.op, used, target, shown: check.shown, met: target === null ? null : checkMet(check.op, used, target) }]
    }),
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

const withJoins = (lines: TableLine[], index: number): DocumentNode => {
  const { row } = lines[index]!
  const joined = joinedCells(lines[index]!)
  const cells = (row.content ?? []).filter((cell) => !joined.includes(joinId(cell)))
  return {
    ...row,
    content: cells.map((cell) => {
      const id = joinId(cell)
      const below = id ? joinedBelow(lines, index, id) : 0
      return below > 0 ? { ...cell, attrs: { ...cell.attrs, rowspan: below + 1 } } : cell
    }),
  }
}

export const printedCopies = (table: DocumentNode, value: unknown): TableCopy[] => copiesOf(table, value, writtenRows)

export const filledTables = (table: DocumentNode, value: unknown): DocumentNode[] =>
  printedCopies(table, value).flatMap((copy) => [
    ...(copy.index > 0 ? [{ type: "paragraph" }] : []),
    {
      ...withoutRepeat(table),
      content: copy.lines.flatMap((line, index) => filledAutos(filled(withoutRepeat(withJoins(copy.lines, index)), line.answers), (auto) => autoText(table, auto, copy, line))),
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
