import { createElement, Fragment, type CSSProperties, type ReactNode } from "react"
import { blockAttrs, blockDefinition, blockFilledText, expandBlock, templateRuntime } from "@/lib/blocks/runtime"
import { resolveBlock, toDocument } from "@silabos/shared/lib/blocks/walk"
import { RESPONSE_NODE, responseAttrs, responseLabel, responseLines, TABLE_KIND } from "@silabos/shared/lib/responseKinds"
import { filledTables, isTable } from "@silabos/shared/lib/responseTable"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

const TAGS: Record<string, string> = {
  paragraph: "p",
  bulletList: "ul",
  orderedList: "ol",
  listItem: "li",
  table: "table",
  tableRow: "tr",
  tableCell: "td",
  tableHeader: "th",
}

export const isFreeTextDocument = (value: unknown): value is DocumentNode =>
  typeof value === "object" && value !== null && (value as DocumentNode).type === "doc"

export const freeTextPlain = (node: DocumentNode): string =>
  node.type === "documentBlock"
    ? blockFilledText(node)
    : node.type === RESPONSE_NODE
      ? responseLines(responseAttrs(node)).join(" ")
      : node.type === "text"
        ? (node.text ?? "")
        : node.type === "variable"
          ? String(node.attrs?.label || "Dato del sistema")
          : (node.content ?? []).map(freeTextPlain).join(" ")

export const freeTextLines = (node: DocumentNode): string => {
  if (node.type === "documentBlock") return blockFilledText(node)
  if (node.type === "text") return node.text ?? ""
  if (node.type === "hardBreak") return "\n"
  if (node.type === RESPONSE_NODE) return responseLines(responseAttrs(node)).join("\n")
  const children = (node.content ?? []).map(freeTextLines)
  if (node.type === "paragraph") return children.join("")
  if (node.type === "tableRow") return children.join(" | ")
  if (node.type === "listItem") return `• ${children.join("\n")}`

  return children.join("\n")
}

const isTableAnswer = (node: DocumentNode): boolean => node.type === RESPONSE_NODE && node.attrs?.kind === TABLE_KIND && isTable(node.attrs.table)

export const tableColumnWidths = (table: DocumentNode): number[] | null => {
  const widths: Array<number | undefined> = []
  let below: number[] = []
  for (const row of table.content ?? []) {
    let column = 0
    for (const cell of row.content ?? []) {
      while ((below[column] ?? 0) > 0) column++
      const span = Math.max(1, Number(cell.attrs?.colspan ?? 1) || 1)
      const rows = Math.max(1, Number(cell.attrs?.rowspan ?? 1) || 1)
      const declared = Array.isArray(cell.attrs?.colwidth) && cell.attrs.colwidth.length === span ? (cell.attrs.colwidth as unknown[]) : []
      for (let offset = 0; offset < span; offset++) {
        const width = declared[offset]
        if (widths[column + offset] === undefined && typeof width === "number" && width > 0) widths[column + offset] = width
        if (rows > 1) below[column + offset] = rows
      }
      column += span
    }
    below = below.map((left) => Math.max(0, left - 1))
  }
  if (widths.every((width) => width === undefined)) return null
  const count = (table.content?.[0]?.content ?? []).reduce((sum, cell) => sum + Math.max(1, Number(cell.attrs?.colspan ?? 1) || 1), 0)

  return Array.from({ length: Math.max(count, widths.length) }, (_, index) => widths[index] ?? 100)
}

export type RenderOptions = {
  variable?: (id: string) => ReactNode | undefined
  node?: (node: DocumentNode, options: RenderOptions) => ReactNode | undefined
  template?: boolean
  screenText?: boolean
}

const element = (tag: string, props: Record<string, unknown> | null, children: ReactNode[] = []): ReactNode => createElement(tag, props, ...children)

const fragment = (children: ReactNode[]): ReactNode => createElement(Fragment, null, ...children)

const styleOf = (style: Record<string, unknown>): CSSProperties | undefined => {
  const entries = Object.entries(style).filter(([, value]) => value !== undefined && value !== null && value !== "")

  return entries.length > 0 ? (Object.fromEntries(entries) as CSSProperties) : undefined
}

const templateBlock = (node: DocumentNode): DocumentNode[] => {
  const attrs = blockAttrs(node)
  const definition = blockDefinition(attrs.kind)
  return definition ? toDocument(resolveBlock(definition, attrs.props, attrs.value, templateRuntime().variables, { template: true })) : []
}

const renderBlock = (node: DocumentNode, options?: RenderOptions): ReactNode => {
  const variables = templateRuntime().variables
  const children = options?.template ? templateBlock(node) : expandBlock(node)
  const shown = options?.template ? { ...options, variable: options.variable ?? ((id: string) => variables[id] ?? "") } : options
  return element(
    "div",
    { className: "document-block", "data-block-kind": String(node.attrs?.kind ?? "") },
    children.map((child) => renderFreeText(child, shown)),
  )
}

export const cellProps = (node: DocumentNode): { colSpan: number; rowSpan: number; style?: CSSProperties } => ({
  colSpan: Number(node.attrs?.colspan ?? 1),
  rowSpan: Number(node.attrs?.rowspan ?? 1),
  style: styleOf({
    backgroundColor: node.attrs?.backgroundColor,
    color: node.attrs?.textColor,
    textAlign: node.attrs?.textAlign,
    fontWeight: node.attrs?.bold === true ? "bold" : node.attrs?.bold === false ? "normal" : undefined,
    fontStyle: node.attrs?.italic === true ? "italic" : undefined,
    borderStyle: node.attrs?.borderStyle === "none" ? "none" : undefined,
    borderWidth: node.attrs?.borderStyle === "thick" ? "2px" : undefined,
  }),
})

export const renderFreeText = (node: DocumentNode, options?: RenderOptions): ReactNode => {
  const custom = options?.node?.(node, options)
  if (custom !== undefined) return custom
  if (node.type === "documentBlock") return renderBlock(node, options)
  if (node.type === "text") {
    const marks = new Set((node.marks ?? []).map((mark) => mark.type))
    const lines = (node.text ?? "").split("\n")
    let content: ReactNode = lines.length === 1 ? lines[0] : createElement(Fragment, null, ...lines.flatMap((line, index) => (index === 0 ? [line] : [createElement("br", { key: `br-${index}` }), line])))
    if (marks.has("italic")) content = element("em", null, [content])
    if (marks.has("underline")) content = element("u", null, [content])
    if (marks.has("bold")) content = element("strong", null, [content])
    const style = (node.marks ?? []).find((mark) => mark.type === "textStyle")?.attrs
    if (style) content = element("span", { style: styleOf({ color: style.color, fontFamily: style.fontFamily, fontSize: typeof style.fontSize === "number" && !options?.screenText ? `${style.fontSize}pt` : undefined }) }, [content])

    return content
  }
  if (node.type === "variable") {
    const replacement = options?.variable?.(String(node.attrs?.id ?? ""))
    if (replacement !== undefined) return replacement

    return element("span", { className: "document-variable" }, [String(node.attrs?.label || "Dato del sistema")])
  }
  if (node.type === "hardBreak") return element("br", null)
  if (isTableAnswer(node)) return fragment(filledTables(node.attrs!.table as unknown as DocumentNode, node.attrs!.value).map((part) => renderFreeText(part, options)))
  if (node.type === RESPONSE_NODE) {
    const lines = responseLines(responseAttrs(node))
    if (lines.length === 0) return element("span", { className: "document-variable" }, [responseLabel(responseAttrs(node))])

    return fragment(lines.flatMap((line, index) => (index === 0 ? [line] : [element("br", null), line])))
  }
  const children = (node.content ?? []).map((child) => renderFreeText(child, options))
  if (node.type === "doc") return element("div", { className: "free-text-view" }, children)
  if (node.type === "table") {
    const widths = tableColumnWidths(node)
    if (widths === null) return element("table", { className: "free-text-table", style: { textAlign: "left" } }, [element("tbody", null, children)])
    const total = widths.reduce((sum, width) => sum + width, 0)

    return element("table", { className: "free-text-table", style: { tableLayout: "fixed", textAlign: "left" } }, [
      element("colgroup", null, widths.map((width) => element("col", { style: { width: `${(width / total) * 100}%` } }))),
      element("tbody", null, children),
    ])
  }
  const tag = node.content?.some(isTableAnswer) ? "div" : (TAGS[node.type] ?? "div")
  if (node.type === "paragraph" && children.length === 0) children.push(element("br", null))
  if ((node.type === "tableCell" || node.type === "tableHeader") && node.attrs?.textOrientation === "vertical" && !options?.screenText) {
    return element(tag, cellProps(node), [element("span", { "data-text-orientation": "vertical", style: { display: "inline-block", writingMode: "vertical-rl", transform: "rotate(180deg)" } }, children)])
  }
  const props =
    node.type === "tableCell" || node.type === "tableHeader"
      ? cellProps(node)
      : node.type === "paragraph"
        ? { style: styleOf({ textAlign: node.attrs?.textAlign === "left" ? undefined : node.attrs?.textAlign }) }
        : null

  return element(tag, props, children)
}
