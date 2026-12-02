import { segments } from "@silabos/shared/lib/blocks/scope"
import type { BlockDefinition } from "@silabos/shared/lib/blocks/types"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { cellColumns, isHeaderRow } from "@/lib/fieldSegments"

export type LayoutSlot =
  | { kind: "value"; value: string; option?: string; mark?: string }
  | { kind: "number"; counter: boolean }
  | { kind: "text"; text: string }
  | { kind: "empty" }

export type LayoutColumn = { slot: LayoutSlot; start: number; span: number }
export type LayoutHead = { text: string; start: number; colSpan: number; rowSpan: number }
export type LayoutTable = { columns: LayoutColumn[]; header: LayoutHead[][] }

const OTHER_SLOTS = ["prop", "item", "sum", "count"]

const slotsIn = (node: DocumentNode): Array<Record<string, unknown>> => (node.type === "slot" ? [node.attrs ?? {}] : (node.content ?? []).flatMap(slotsIn))

const repeatOf = (node: DocumentNode): string | undefined => (node.attrs as { repeat?: { value?: string } } | undefined)?.repeat?.value

const span = (cell: DocumentNode, name: "colspan" | "rowspan"): number => Math.max(1, Number(cell.attrs?.[name] ?? 1) || 1)

const inlineText = (nodes: DocumentNode[], variables: Record<string, string>): string =>
  nodes
    .map((node) =>
      node.type === "text" ? (node.text ?? "") : node.type === "hardBreak" ? " " : node.type === "variable" ? (variables[String(node.attrs?.id ?? "")] ?? "") : inlineText(node.content ?? [], variables),
    )
    .join("")

const cellText = (cell: DocumentNode, variables: Record<string, string>): string =>
  (cell.content ?? [])
    .map((block) => inlineText([block], variables))
    .join(" ")
    .replace(/\(\s*\)/g, "")
    .replace(/\s+/g, " ")
    .trim()

const slotOf = (cell: DocumentNode, variables: Record<string, string>): LayoutSlot => {
  const attrs = slotsIn(cell)[0]
  if (!attrs) {
    const text = cellText(cell, variables)
    return text ? { kind: "text", text } : { kind: "empty" }
  }
  if (typeof attrs.value === "string") {
    return {
      kind: "value",
      value: attrs.value,
      ...(typeof attrs.option === "string" ? { option: attrs.option } : {}),
      ...(typeof attrs.mark === "string" ? { mark: attrs.mark } : {}),
    }
  }
  if (typeof attrs.counter === "string") return { kind: "number", counter: true }
  if (OTHER_SLOTS.some((name) => typeof attrs[name] === "string")) return { kind: "empty" }
  return { kind: "number", counter: false }
}

const layoutTable = (table: DocumentNode, rowIndex: number, variables: Record<string, string>): LayoutTable => {
  const rows = table.content ?? []
  let top = rowIndex
  while (top > 0 && isHeaderRow(rows[top - 1]!)) top--
  const headerRows = rows.slice(top, rowIndex)
  const repeated = rows[rowIndex]!
  const starts = cellColumns({ type: "table", content: [...headerRows, repeated] })
  const columns = (repeated.content ?? []).map((cell, index) => ({ slot: slotOf(cell, variables), start: starts.at(-1)![index]!, span: span(cell, "colspan") }))
  const header: LayoutHead[][] = headerRows.map((row, at) =>
    (row.content ?? []).map((cell, index) => ({ text: cellText(cell, variables), start: starts[at]![index]!, colSpan: span(cell, "colspan"), rowSpan: Math.min(span(cell, "rowspan"), headerRows.length - at) })),
  )
  const width = Math.max(0, ...columns.map((column) => column.start + column.span), ...header.flat().map((head) => head.start + head.colSpan))
  const taken = header.map(() => new Set<number>())
  header.forEach((row, at) => {
    for (const head of row) for (let down = 0; down < head.rowSpan; down++) for (let across = 0; across < head.colSpan; across++) taken[at + down]!.add(head.start + across)
  })
  header.forEach((row, at) => {
    for (let column = 0; column < width; column++) {
      if (taken[at]!.has(column)) continue
      let rowSpan = 0
      while (at + rowSpan < header.length && !taken[at + rowSpan]!.has(column)) taken[at + rowSpan++]!.add(column)
      row.push({ text: "", start: column, colSpan: 1, rowSpan })
    }
    row.sort((first, second) => first.start - second.start)
  })
  return { columns, header }
}

const collect = (nodes: DocumentNode[], prefix: string[], variables: Record<string, string>, found: Record<string, LayoutTable>): void => {
  for (const node of nodes) {
    const repeat = repeatOf(node)
    const scope = repeat === undefined ? prefix : [...prefix, ...segments(repeat), "*"]
    if (node.type === "table") {
      ;(node.content ?? []).forEach((row, rowIndex) => {
        const list = repeatOf(row)
        if (list === undefined) return
        found[[...scope, ...segments(list)].join(".")] ??= layoutTable(node, rowIndex, variables)
      })
    }
    if (node.content) collect(node.content, scope, variables, found)
  }
}

export const layoutTables = (definition: BlockDefinition | null, variables: Record<string, string>): Record<string, LayoutTable> => {
  const found = Object.create(null) as Record<string, LayoutTable>
  if (definition) collect(definition.layout, [], variables, found)
  return found
}
