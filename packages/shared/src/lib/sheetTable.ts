import { RESPONSE_NODE, responseAttrs, responseLines } from "./responseKinds"
import { AUTO_NODE, autoText, cellName, placedCells, printedCopies, repeatOf, responseId, type TableCopy, type TableLine } from "./responseTable"
import { joinedCells, joinId } from "./tableJoins"
import { OPTION_SEPARATOR } from "./sheetMarks"
import { nodesOfType, type DocumentNode } from "./templateDocument"

export type SheetPiece = { texto: string } | { clave: string; nombre: string }
export type SheetAlign = "center" | "right" | "justify"
export type SheetCell = { fila: number; columna: number; filas: number; columnas: number; alineacion?: SheetAlign; renglones: SheetPiece[][] }
export type SheetTable = { columnas: number[]; filas: number; celdas: SheetCell[] }
export type CellTexts = Record<string, string>
export type PrintedCopy = { celdas: CellTexts; filas: Record<string, CellTexts[]>; unidas?: Record<string, number[]> }

const SEPARATOR = "/"
const USUAL_WIDTH = 100
const NUMBERS = "1, 2, 3…"
const SUM = "Suma"
const ALIGNS: readonly unknown[] = ["center", "right", "justify"] satisfies SheetAlign[]

export const cellKey = (question: string, cell: string): string => `${question}${SEPARATOR}${cell}`

export const splitCellKey = (key: string): { question: string; cell: string } | null => {
  const at = key.indexOf(SEPARATOR)
  return at < 0 || key.slice(0, at).includes(OPTION_SEPARATOR) ? null : { question: key.slice(0, at), cell: key.slice(at + 1) }
}

export const autoKey = (auto: DocumentNode, repeat: string | undefined): string => {
  if (auto.attrs?.kind === "numero") return `numero_${repeat ?? "tabla"}`
  return typeof auto.attrs?.id === "string" ? auto.attrs.id : ""
}

const pieceOf = (table: DocumentNode, node: DocumentNode, question: string, repeat: string | undefined): SheetPiece[] => {
  if (node.type === "text") return node.text ? [{ texto: node.text }] : []
  if (node.type === RESPONSE_NODE) return [{ clave: cellKey(question, responseId(node)), nombre: cellName(table, responseId(node)) || question }]
  if (node.type !== AUTO_NODE) return (node.content ?? []).flatMap((child) => pieceOf(table, child, question, repeat))
  const key = autoKey(node, repeat)
  return key ? [{ clave: cellKey(question, key), nombre: node.attrs?.kind === "numero" ? NUMBERS : SUM }] : []
}

const widthsOf = (table: DocumentNode): number[] => {
  const cells = placedCells(table)
  const widths = Array.from({ length: Math.max(1, ...cells.map(({ column, colspan }) => column + colspan)) }, () => 0)
  for (const { cell, column, colspan } of cells) {
    const declared = Array.isArray(cell.attrs?.colwidth) ? (cell.attrs.colwidth as unknown[]) : []
    for (let offset = 0; offset < colspan; offset++) {
      const width = declared[offset]
      if (widths[column + offset] === 0 && typeof width === "number" && width > 0) widths[column + offset] = width
    }
  }
  return widths.map((width) => width || USUAL_WIDTH)
}

export const sheetTable = (question: string, table: DocumentNode): SheetTable => ({
  columnas: widthsOf(table),
  filas: (table.content ?? []).length,
  celdas: placedCells(table).map(({ cell, row, column, rowspan, colspan }) => {
    const repeat = repeatOf(table.content![row]!)?.id
    const align = cell.attrs?.textAlign
    return {
      fila: row,
      columna: column,
      filas: rowspan,
      columnas: colspan,
      ...(ALIGNS.includes(align) ? { alineacion: align as SheetAlign } : {}),
      renglones: (cell.content ?? []).map((line) => pieceOf(table, line, question, repeat)),
    }
  }),
})

export type SheetKind = "repite" | "suma" | "numero"

export const cellKinds = (question: string, table: DocumentNode): Record<string, SheetKind> => {
  const kinds: Record<string, SheetKind> = {}
  for (const { cell, row } of placedCells(table)) {
    const repeat = repeatOf(table.content![row]!)?.id
    for (const auto of nodesOfType(cell, AUTO_NODE)) {
      const key = autoKey(auto, repeat)
      if (key) kinds[cellKey(question, key)] = auto.attrs?.kind === "numero" ? "numero" : "suma"
    }
    if (repeat) for (const response of nodesOfType(cell, RESPONSE_NODE)) kinds[cellKey(question, responseId(response))] = "repite"
  }
  return kinds
}

export type TableTraits = { repiten: string[]; suman: number; unibles: string[]; numeradas: boolean }

export const tableTraits = (table: DocumentNode): TableTraits => {
  const traits: TableTraits = { repiten: [], suman: 0, unibles: [], numeradas: false }
  const named = (list: string[], name: string): void => {
    if (name && !list.includes(name)) list.push(name)
  }
  for (const { cell, row } of placedCells(table)) {
    const repeats = repeatOf(table.content![row]!) !== null
    for (const auto of nodesOfType(cell, AUTO_NODE)) {
      if (auto.attrs?.kind === "numero") traits.numeradas = true
      else traits.suman++
    }
    for (const response of nodesOfType(cell, RESPONSE_NODE)) {
      const id = responseId(response)
      if (repeats) named(traits.repiten, cellName(table, id) || id)
    }
    const joinable = joinId(cell)
    if (joinable) named(traits.unibles, cellName(table, joinable))
  }
  return traits
}

export const cellKeys = (question: string, table: DocumentNode): string[] => [
  ...new Set(sheetTable(question, table).celdas.flatMap(({ renglones }) => renglones.flat().flatMap((piece) => ("clave" in piece ? [piece.clave] : [])))),
]

const textsOf = (table: DocumentNode, copy: TableCopy, line: TableLine): CellTexts =>
  Object.fromEntries([
    ...nodesOfType(line.row, RESPONSE_NODE).map((response) => {
      const id = responseId(response)
      return [id, responseLines({ ...responseAttrs(response), value: line.answers[id] ?? null }).join("\n")] as const
    }),
    ...nodesOfType(line.row, AUTO_NODE).map((auto) => [autoKey(auto, line.repeat?.id), autoText(table, auto, copy, line)] as const),
  ])

export const printedTable = (table: DocumentNode, value: unknown): PrintedCopy[] =>
  printedCopies(table, value).map((copy) => {
    const printed: PrintedCopy = { celdas: {}, filas: {} }
    for (const line of copy.lines) {
      const texts = textsOf(table, copy, line)
      for (const id of joinedCells(line)) ((printed.unidas ??= {})[id] ??= []).push(line.index)
      if (line.repeat) (printed.filas[line.repeat.id] ??= []).push(texts)
      else Object.assign(printed.celdas, texts)
    }
    return printed
  })
