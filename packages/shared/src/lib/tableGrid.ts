import { nodesOfType, RESPONSE_NODE, type DocumentNode } from "./templateDocument"

export const AUTO_NODE = "auto"
export const AUTO_KINDS = ["suma", "numero"] as const
export type AutoKind = (typeof AUTO_KINDS)[number]
export const SUM_GOALS: Record<string, { label: string; name: string }> = {
  horas_docencia: { label: "ACD", name: "Horas de docencia (ACD)" },
  horas_practicas: { label: "APE", name: "Horas de prácticas (APE)" },
  horas_autonomas: { label: "AA", name: "Horas de aprendizaje autónomo (AA)" },
}

export type PlacedCell = { cell: DocumentNode; row: number; column: number; rowspan: number; colspan: number }

export const spanOf = (cell: DocumentNode, name: "rowspan" | "colspan"): number => {
  const span = cell.attrs?.[name]
  return typeof span === "number" && Number.isInteger(span) && span > 0 ? span : 1
}

export const isTable = (value: unknown): value is DocumentNode =>
  typeof value === "object" && value !== null && (value as DocumentNode).type === "table" && Array.isArray((value as DocumentNode).content)

export const tableResponses = (table: DocumentNode): DocumentNode[] => nodesOfType(table, RESPONSE_NODE)

export const responseId = (response: DocumentNode): string => (typeof response.attrs?.id === "string" ? response.attrs.id : "")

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
