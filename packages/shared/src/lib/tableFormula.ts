import { AUTO_NODE, placedCells, responseId, tableResponses, type PlacedCell } from "./tableGrid"
import { nodesOfType, type DocumentNode } from "./templateDocument"

export type Reference = { cells: string[] }
type Box = { top: number; left: number; bottom: number; right: number }

const BROKEN = "#¡REF!"

export const columnLetter = (column: number): string => (column < 26 ? "" : columnLetter(Math.floor(column / 26) - 1)) + String.fromCharCode(65 + (column % 26))

export const cellAddress = ({ row, column }: { row: number; column: number }): string => `${columnLetter(column)}${row + 1}`

export const formulaAutos = (cell: DocumentNode): DocumentNode[] => nodesOfType(cell, AUTO_NODE).filter((auto) => auto.attrs?.kind === "suma")

const keysOf = (cell: DocumentNode): string[] => [...tableResponses(cell).map(responseId), ...formulaAutos(cell).map(({ attrs }) => (typeof attrs?.id === "string" ? attrs.id : ""))].filter(Boolean)

const summable = (cells: PlacedCell[], own: PlacedCell | undefined): PlacedCell[] => cells.filter((cell) => cell !== own && keysOf(cell.cell).length > 0)

const boxOf = (cells: PlacedCell[]): Box => ({
  top: Math.min(...cells.map(({ row }) => row)),
  left: Math.min(...cells.map(({ column }) => column)),
  bottom: Math.max(...cells.map(({ row }) => row)),
  right: Math.max(...cells.map(({ column }) => column)),
})

const inBox = (cells: PlacedCell[], { top, left, bottom, right }: Box): PlacedCell[] => cells.filter(({ row, column }) => row >= top && row <= bottom && column >= left && column <= right)

const referenced = (cells: PlacedCell[], own: PlacedCell | undefined, { cells: keys }: Reference): PlacedCell[] => {
  const alive = cells.filter((cell) => cell !== own && keysOf(cell.cell).some((key) => keys.includes(key)))
  return alive.length > 0 ? inBox(summable(cells, own), boxOf(alive)) : []
}

const isNumber = ({ cell }: PlacedCell): boolean => tableResponses(cell).some((response) => response.attrs?.kind === "numero")

const reference = (cells: PlacedCell[]): Reference[] => (cells.length > 0 ? [{ cells: cells.flatMap(({ cell }) => keysOf(cell)) }] : [])

const suggested = (cells: PlacedCell[], own: PlacedCell): Reference[] => {
  const above = cells.filter((cell) => cell.row < own.row && cell.column >= own.column && cell.column + cell.colspan <= own.column + own.colspan && isNumber(cell))
  return above.length > 0 ? reference(above) : reference(cells.filter((cell) => cell.row === own.row && cell.column < own.column && isNumber(cell)))
}

export const suggestedSum = (table: DocumentNode, index: number): Reference[] => {
  const cells = placedCells(table)
  return cells[index] ? suggested(cells, cells[index]) : []
}

const referencesOf = (cells: PlacedCell[], own: PlacedCell): Reference[] => {
  const refs = formulaAutos(own.cell)[0]?.attrs?.refs
  return Array.isArray(refs) ? (refs as unknown as Reference[]).filter((ref) => Array.isArray(ref?.cells)) : suggested(cells, own)
}

export const sumCells = (cells: PlacedCell[], own: PlacedCell): PlacedCell[] => [...new Set(referencesOf(cells, own).flatMap((ref) => referenced(cells, own, ref)))]

export const formulaText = (table: DocumentNode, index: number): string => {
  const cells = placedCells(table)
  const own = cells[index]
  const parts = (own ? referencesOf(cells, own) : []).map((ref) => {
    const found = referenced(cells, own, ref)
    if (found.length === 0) return BROKEN
    const { top, left, bottom, right } = boxOf(found)
    const [from, to] = [cellAddress({ row: top, column: left }), cellAddress({ row: bottom, column: right })]
    return from === to ? from : `${from}:${to}`
  })
  return `=SUMA(${parts.length > 0 ? parts.join(";") : BROKEN})`
}

const columnIndex = (letters: string): number => [...letters.toUpperCase()].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1

const ADDRESS = /^([a-z]{1,2})(\d{1,3})?$/i
const FORMULA = /^=\s*(?:suma\s*\(([^()]*)\)?|([^()]+))$/i

const boxFrom = (text: string): Box | null => {
  const ends = text.split(":").map((end) => ADDRESS.exec(end.trim()))
  const [from, to = from] = ends
  if (!from || !to || ends.length > 2) return null
  const columns = [columnIndex(from[1]!), columnIndex(to[1]!)]
  const rows = [from[2] ? Number(from[2]) - 1 : 0, to[2] ? Number(to[2]) - 1 : Number.POSITIVE_INFINITY]
  return { top: Math.min(...rows), bottom: Math.max(...rows), left: Math.min(...columns), right: Math.max(...columns) }
}

const covers = ({ row, column, rowspan, colspan }: PlacedCell, { top, left, bottom, right }: Box): boolean => row <= bottom && row + rowspan > top && column <= right && column + colspan > left

export const formulaCells = (table: DocumentNode, index: number, text: string): PlacedCell[][] | null => {
  const found = FORMULA.exec(text.trim())
  if (!found) return null
  const cells = placedCells(table)
  const boxes = (found[1] ?? found[2] ?? "").split(/[;,+]/).map((part) => boxFrom(part.trim()))
  return boxes.map((box) => (box ? summable(cells, cells[index]).filter((cell) => covers(cell, box)) : []))
}

export const parseFormula = (table: DocumentNode, index: number, text: string): Reference[] | null => {
  const groups = formulaCells(table, index, text)
  return groups && groups.every((cells) => cells.length > 0) ? groups.flatMap(reference) : null
}
