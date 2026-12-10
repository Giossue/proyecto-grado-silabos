import { Extension, mergeAttributes, Node, type Editor } from "@tiptap/core"
import { Table, TableRow } from "@tiptap/extension-table"
import type { Node as ProseNode, Schema } from "@tiptap/pm/model"
import { Plugin, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state"
import { cellAround, CellSelection, isInTable, selectedRect } from "@tiptap/pm/tables"
import { Decoration, DecorationSet } from "@tiptap/pm/view"
import StarterKit from "@tiptap/starter-kit"
import { DocumentResponse, DocumentTableCell, DocumentTableHeader } from "@/components/domain/syllabus/fieldDocumentExtensions"
import { questionTypeOf } from "@/components/domain/configuration/templateFormModel"
import { emptyResponse, RESPONSE_NODE, responseAttrs, responseLabel, type ResponseAttrs } from "@silabos/shared/lib/responseKinds"
import { AUTO_KINDS, AUTO_NODE, SUM_GOALS, type AutoKind, type Repeat } from "@silabos/shared/lib/responseTable"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

export const GRID_COLUMNS = 24
export const GRID_ROWS = 100

export type ChosenCell = { pos: number; node: ProseNode }
export type CellAuto = { kind: AutoKind; goal: string | null }

const newKey = (start: string): string => `${start}_${Math.random().toString(36).slice(2, 10).padEnd(8, "0")}`
export const newCellKey = (): string => newKey("celda")
export const newRowKey = (): string => newKey("fila")
export const newTableKey = (): string => newKey("tabla")

const nodeIn = (cell: ProseNode, type: string): ProseNode | null => {
  let found: ProseNode | null = null
  cell.descendants((node) => {
    if (found === null && node.type.name === type) found = node
    return found === null
  })
  return found
}

export const cellAnswer = (cell: ProseNode): ResponseAttrs | null => {
  const response = nodeIn(cell, RESPONSE_NODE)
  return response ? responseAttrs({ type: RESPONSE_NODE, attrs: response.attrs }) : null
}

const autoAttrs = (attrs: Record<string, unknown>): CellAuto => ({
  kind: AUTO_KINDS.find((kind) => kind === attrs.kind) ?? "suma",
  goal: typeof attrs.goal === "string" && attrs.goal !== "" ? attrs.goal : null,
})

export const cellAuto = (cell: ProseNode): CellAuto | null => {
  const auto = nodeIn(cell, AUTO_NODE)
  return auto ? autoAttrs(auto.attrs) : null
}

export const chosenCells = (state: EditorState): ChosenCell[] => {
  if (!isInTable(state)) return []
  const rect = selectedRect(state)
  return rect.map.cellsInRect(rect).map((offset) => ({ pos: rect.tableStart + offset, node: state.doc.nodeAt(rect.tableStart + offset)! }))
}

export type ChosenRow = { pos: number; repeat: Repeat | null; merged: boolean }

const isRepeat = (value: unknown): value is Repeat => typeof value === "object" && value !== null && typeof (value as Repeat).id === "string"

export const chosenRow = (state: EditorState): ChosenRow | null => {
  if (!isInTable(state)) return null
  const rect = selectedRect(state)
  if (rect.bottom - rect.top !== 1) return null
  let pos = rect.tableStart
  for (let index = 0; index < rect.top; index++) pos += rect.table.child(index).nodeSize
  const row = rect.table.child(rect.top)
  let merged = row.childCount === 0
  row.forEach((cell) => {
    if (Number(cell.attrs.rowspan ?? 1) > 1) merged = true
  })
  return { pos, repeat: isRepeat(row.attrs.repeat) ? row.attrs.repeat : null, merged }
}

export const setRowRepeat = (editor: Editor, repeat: Repeat | null): void => {
  const row = chosenRow(editor.state)
  if (row) editor.view.dispatch(editor.state.tr.setNodeMarkup(row.pos, undefined, { ...editor.state.doc.nodeAt(row.pos)!.attrs, repeat }))
}

export const formulaLabel = ({ kind, goal }: CellAuto): string => (kind === "numero" ? "1, 2, 3…" : goal ? `Suma ${SUM_GOALS[goal] ?? ""}`.trim() : "Suma")

export const FORMULAS: CellAuto[] = [...[null, ...Object.keys(SUM_GOALS)].map((goal): CellAuto => ({ kind: "suma", goal })), { kind: "numero", goal: null }]

export const typedFormula = (state: EditorState): { pos: number; query: string } | null => {
  const { selection } = state
  if (!(selection instanceof TextSelection) || !selection.empty || !isInTable(state)) return null
  const $cell = cellAround(selection.$head)
  const cell = $cell?.nodeAfter
  if (!$cell || !cell || cellAnswer(cell) || cellAuto(cell)) return null
  const text = cell.textContent.trim()
  return text.startsWith("=") ? { pos: $cell.pos, query: text.slice(1).trim() } : null
}

export const tableRepeat = (state: EditorState): Repeat | null => {
  const repeat: unknown = state.doc.firstChild?.attrs.repeat
  return isRepeat(repeat) ? repeat : null
}

export const setTableRepeat = (editor: Editor, repeat: Repeat | null): void =>
  editor.view.dispatch(editor.state.tr.setNodeMarkup(0, undefined, { ...editor.state.doc.firstChild!.attrs, repeat }))

const answerParagraph = (schema: Schema, attrs: ResponseAttrs): ProseNode => {
  const { id, showIf: _showIf, value: _value, kind, options, ...settings } = attrs
  void [_showIf, _value]
  return schema.nodes.paragraph!.create(null, schema.nodes[RESPONSE_NODE]!.create(emptyResponse(kind, options, settings, { id: id || newCellKey() }).attrs))
}

const fillCells = (editor: Editor, contentOf: (cell: ProseNode) => ProseNode): void => {
  const { state } = editor
  const cells = chosenCells(state)
  if (cells.length === 0) return
  const several = state.selection instanceof CellSelection && cells.length > 1
  const { tr } = state
  for (const { pos, node } of [...cells].reverse()) tr.replaceWith(pos + 1, pos + node.nodeSize - 1, contentOf(node))
  if (!several) tr.setSelection(TextSelection.near(tr.doc.resolve(cells[0]!.pos + 1)))
  editor.view.dispatch(tr)
}

export const setCellText = (editor: Editor): void => fillCells(editor, () => editor.schema.nodes.paragraph!.create())

export const setCellAnswer = (editor: Editor, attrsOf: (current: ResponseAttrs | null) => ResponseAttrs): void =>
  fillCells(editor, (cell) => {
    const current = cellAnswer(cell)
    return answerParagraph(editor.schema, { ...attrsOf(current), id: current?.id })
  })

export const setCellAuto = (editor: Editor, auto: CellAuto): void =>
  fillCells(editor, () => editor.schema.nodes.paragraph!.create(null, editor.schema.nodes[AUTO_NODE]!.create(auto)))

export const gridSize = (state: EditorState): { rows: number; columns: number } => {
  if (!isInTable(state)) return { rows: 0, columns: 0 }
  const { map } = selectedRect(state)
  return { rows: map.height, columns: map.width }
}

export const gridTable = (editor: Editor): DocumentNode => {
  const document = JSON.parse(JSON.stringify(editor.getJSON())) as DocumentNode
  return document.content![0]!
}

const tidyCells = (state: EditorState): Transaction | null => {
  const { tr, schema, doc } = state
  const used = new Set<string>()
  const changes: Array<{ from: number; to: number; attrs: ResponseAttrs }> = []
  let tidied = false
  doc.descendants((node, pos) => {
    if (node.type.name === "tableRow" && node.attrs.repeat) {
      const repeat = isRepeat(node.attrs.repeat) ? node.attrs.repeat : null
      if (!repeat || used.has(repeat.id)) {
        tidied = true
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, repeat: repeat ? { ...repeat, id: newRowKey() } : null })
      } else used.add(repeat.id)
      return true
    }
    if (node.type.name !== "tableCell" && node.type.name !== "tableHeader") return true
    const attrs = cellAnswer(node)
    if (!attrs) return false
    const alone = node.childCount === 1 && node.firstChild!.childCount === 1
    const fresh = !attrs.id || used.has(attrs.id)
    const id = fresh ? newCellKey() : attrs.id!
    used.add(id)
    if (fresh || !alone) changes.push({ from: pos + 1, to: pos + node.nodeSize - 1, attrs: { ...attrs, id } })
    return false
  })
  if (changes.length === 0) return tidied ? tr : null
  for (const { from, to, attrs } of changes.reverse()) tr.replaceWith(from, to, answerParagraph(schema, attrs))
  return tr
}

const hasCells = (doc: ProseNode): boolean => {
  const table = doc.firstChild
  if (doc.childCount !== 1 || table?.type.name !== "table" || table.childCount === 0) return false
  let filled = true
  table.forEach((row) => {
    if (row.childCount === 0 && table.childCount === 1) filled = false
  })
  return filled
}

const GridRules = Extension.create({
  name: "gridRules",
  addProseMirrorPlugins: () => [
    new Plugin({
      filterTransaction: (transaction) => !transaction.docChanged || hasCells(transaction.doc),
      appendTransaction: (transactions, _before, state) => (transactions.some((transaction) => transaction.docChanged) ? tidyCells(state) : null),
      props: {
        decorations: (state) => {
          if (state.selection instanceof CellSelection) return null
          const $cell = isInTable(state) ? cellAround(state.selection.$head) : null
          return $cell ? DecorationSet.create(state.doc, [Decoration.node($cell.pos, $cell.pos + $cell.nodeAfter!.nodeSize, { class: "grid-cell--chosen" })]) : null
        },
      },
    }),
  ],
})

const hexColor = (color: string): string | null => {
  const parts = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/.exec(color)
  if (parts) return parts[4] !== undefined && Number(parts[4]) === 0 ? null : `#${parts.slice(1, 4).map((part) => Number(part).toString(16).padStart(2, "0")).join("")}`.toUpperCase()
  return /^#[0-9a-f]{6}$/i.test(color) ? color.toUpperCase() : null
}

const ALIGNMENTS = ["left", "center", "right", "justify"]
const pastedLook = (parent: Record<string, unknown>) => ({
  ...parent,
  backgroundColor: { ...(parent.backgroundColor as object), parseHTML: (element: HTMLElement) => hexColor(element.style.backgroundColor) },
  textColor: { ...(parent.textColor as object), parseHTML: (element: HTMLElement) => hexColor(element.style.color) },
  textAlign: { ...(parent.textAlign as object), parseHTML: (element: HTMLElement) => (ALIGNMENTS.includes(element.style.textAlign) ? element.style.textAlign : null) },
})

const GridDocument = Node.create({ name: "doc", topNode: true, content: "table" })
const repeatAttribute = { default: null, parseHTML: () => null, renderHTML: ({ repeat }: { repeat?: Repeat | null }) => (repeat ? { "data-repeat": "" } : {}) }
const GridTable = Table.extend({
  addAttributes() {
    return { ...this.parent?.(), repeat: repeatAttribute }
  },
  addKeyboardShortcuts() {
    return {
      Tab: () => this.editor.commands.goToNextCell() || (this.editor.can().addRowAfter() && this.editor.chain().addRowAfter().goToNextCell().run()),
      "Shift-Tab": () => this.editor.commands.goToPreviousCell(),
    }
  },
})
const GridCell = DocumentTableCell.extend({ content: "paragraph+", addAttributes() { return pastedLook(this.parent?.() ?? {}) } })
const GridHeader = DocumentTableHeader.extend({ content: "paragraph+", addAttributes() { return pastedLook(this.parent?.() ?? {}) } })

const GridResponse = DocumentResponse.extend({
  renderHTML({ node, HTMLAttributes }) {
    const attrs = responseAttrs({ type: RESPONSE_NODE, attrs: node.attrs })
    return ["span", mergeAttributes(HTMLAttributes, { "data-response": JSON.stringify(node.attrs), class: "document-response", contenteditable: "false" }), questionTypeOf(attrs)?.label ?? responseLabel(attrs)]
  },
})

const GridAuto = Node.create({
  name: AUTO_NODE,
  group: "inline",
  inline: true,
  atom: true,
  addAttributes: () => ({ kind: { default: "suma", rendered: false }, goal: { default: null, rendered: false } }),
  parseHTML: () => [{ tag: "span[data-auto]", getAttrs: (element) => autoAttrs({ kind: element.dataset.auto, goal: element.dataset.goal }) }],
  renderHTML: ({ node }) => {
    const { kind, goal } = autoAttrs(node.attrs)
    return ["span", { "data-auto": kind, ...(goal ? { "data-goal": goal } : {}), class: "document-auto", contenteditable: "false" }, `= ${formulaLabel({ kind, goal })}`]
  },
})

const GridRow = TableRow.extend({
  addAttributes() {
    return { ...this.parent?.(), repeat: repeatAttribute }
  },
})

export const gridExtensions = () => [
  StarterKit.configure({ document: false, heading: false, blockquote: false, code: false, codeBlock: false, horizontalRule: false, link: false, strike: false, bulletList: false, orderedList: false, listItem: false, listKeymap: false, trailingNode: false, undoRedo: false, dropcursor: false, gapcursor: false }),
  GridDocument,
  GridTable.configure({ resizable: true, cellMinWidth: 40 }),
  GridRow,
  GridHeader,
  GridCell,
  GridResponse,
  GridAuto,
  GridRules,
]
