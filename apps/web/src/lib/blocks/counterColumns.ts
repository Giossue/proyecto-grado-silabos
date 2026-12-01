import { segments } from "@silabos/shared/lib/blocks/scope"
import type { BlockDefinition } from "@silabos/shared/lib/blocks/types"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { cellColumns } from "@/lib/fieldSegments"

export type CounterColumn = { name: string; after: string | null; header: DocumentNode[] }

type Slot = { value?: unknown; counter?: unknown }

const slotsIn = (node: DocumentNode): Slot[] => (node.type === "slot" ? [(node.attrs ?? {}) as Slot] : (node.content ?? []).flatMap(slotsIn))

const repeatOf = (node: DocumentNode): string | undefined => (node.attrs as { repeat?: { value?: string } } | undefined)?.repeat?.value

const colspan = (cell: DocumentNode): number => Math.max(1, Number(cell.attrs?.colspan ?? 1) || 1)

const headerAbove = (table: DocumentNode, rowIndex: number, cellIndex: number): DocumentNode[] => {
  const starts = cellColumns(table)
  const column = starts[rowIndex]![cellIndex]!
  for (let row = rowIndex - 1; row >= 0; row--) {
    const cells = table.content?.[row]?.content ?? []
    const found = cells.find((cell, index) => cell.type === "tableHeader" && starts[row]![index]! <= column && column < starts[row]![index]! + colspan(cell))
    if (found) return found.content ?? []
  }
  return []
}

const collect = (nodes: DocumentNode[], prefix: string[], found: Record<string, CounterColumn>): void => {
  for (const node of nodes) {
    const repeat = repeatOf(node)
    const scope = repeat === undefined ? prefix : [...prefix, ...segments(repeat), "*"]
    if (node.type === "table") {
      ;(node.content ?? []).forEach((row, rowIndex) => {
        const list = repeatOf(row)
        if (list === undefined) return
        const cells = row.content ?? []
        const at = cells.findIndex((cell) => slotsIn(cell).some((slot) => typeof slot.counter === "string"))
        if (at < 0) return
        const name = String(slotsIn(cells[at]!).find((slot) => typeof slot.counter === "string")!.counter)
        const before = cells.slice(0, at).flatMap(slotsIn).flatMap((slot) => (typeof slot.value === "string" ? [slot.value] : []))
        found[[...scope, ...segments(list)].join(".")] = { name, after: before.at(-1) ?? null, header: headerAbove(node, rowIndex, at) }
      })
    }
    if (node.content) collect(node.content, scope, found)
  }
}

export const counterColumns = (definition: BlockDefinition | null): Record<string, CounterColumn> => {
  const found = Object.create(null) as Record<string, CounterColumn>
  if (definition) collect(definition.layout, [], found)
  return found
}

const inlineText = (nodes: DocumentNode[], variables: Record<string, string>): string =>
  nodes
    .map((node) =>
      node.type === "text" ? (node.text ?? "") : node.type === "hardBreak" ? " " : node.type === "variable" ? (variables[String(node.attrs?.id ?? "")] ?? "") : inlineText(node.content ?? [], variables),
    )
    .join("")

export const counterTitle = (column: CounterColumn, variables: Record<string, string>): string => {
  const text = column.header
    .map((block) => inlineText([block], variables))
    .join(" ")
    .replace(/\(\s*\)/g, "")
    .replace(/\s+/g, " ")
    .trim()
  return text || column.name.charAt(0).toUpperCase() + column.name.slice(1)
}
