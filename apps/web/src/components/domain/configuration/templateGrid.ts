import { Extension, mergeAttributes, Node, type CommandProps, type Editor } from "@tiptap/core"
import { Table, TableCell, TableHeader, TableRow, TableView } from "@tiptap/extension-table"
import type { Node as ProseNode, ResolvedPos, Schema } from "@tiptap/pm/model"
import { Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state"
import { cellAround, CellSelection, columnResizing, columnResizingPluginKey, isInTable, selectedRect, TableMap, tableEditingKey } from "@tiptap/pm/tables"
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view"
import StarterKit from "@tiptap/starter-kit"
import { DocumentResponse } from "@/components/domain/syllabus/fieldDocumentExtensions"
import { questionTypeOf } from "@/components/domain/configuration/templateFormModel"
import { emptyResponse, RESPONSE_NODE, responseAttrs, responseLabel, type ResponseAttrs } from "@silabos/shared/lib/responseKinds"
import { AUTO_KINDS, AUTO_NODE, cellCheck, cellName, placedCells, tableResponses, type AutoKind, type CellCheck, type Repeat } from "@silabos/shared/lib/responseTable"
import { cellAddress, formulaAutos as formulaAutosOf, formulaCells, formulaText, parseFormula, sumCells, type Reference } from "@silabos/shared/lib/tableFormula"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

export const GRID_COLUMNS = 24
export const GRID_ROWS = 100

export type ChosenCell = { pos: number; node: ProseNode }
export type CellAuto = { kind: AutoKind; id: string | null; refs: Reference[] | null; goal: string | null; check: CellCheck | null }
export type CheckCell = { id: string; label: string }
export type TypedFormula = { pos: number; index: number; text: string }
type HeldFormula = { pos: number; id: string | null; goal: string | null; check: CellCheck | null }

const newKey = (start: string): string => `${start}_${Math.random().toString(36).slice(2, 10).padEnd(8, "0")}`
export const newCellKey = (): string => newKey("celda")
export const newRowKey = (): string => newKey("fila")
const newSumKey = (): string => newKey("suma")
const newTableKey = (): string => newKey("tabla")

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
  id: typeof attrs.id === "string" && attrs.id !== "" ? attrs.id : null,
  refs: Array.isArray(attrs.refs) ? (attrs.refs as Reference[]) : null,
  goal: typeof attrs.goal === "string" && attrs.goal !== "" ? attrs.goal : null,
  check: typeof attrs.check === "object" && attrs.check !== null ? cellCheck({ check: attrs.check as Record<string, unknown> }) : null,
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

export const NUMBERING: CellAuto = { kind: "numero", id: null, refs: null, goal: null, check: null }

const cellPositions = (doc: ProseNode): number[] => {
  const positions: number[] = []
  doc.descendants((node, pos) => {
    if (node.type.name !== "tableCell" && node.type.name !== "tableHeader") return true
    positions.push(pos)
    return false
  })
  return positions
}

const designOf = (doc: ProseNode): DocumentNode => doc.firstChild!.toJSON() as DocumentNode

export const typedFormula = (state: EditorState): TypedFormula | null => {
  const { selection } = state
  if (!(selection instanceof TextSelection) || !selection.empty || !isInTable(state)) return null
  const $cell = cellAround(selection.$head)
  const cell = $cell?.nodeAfter
  if (!$cell || !cell || cellAnswer(cell) || cellAuto(cell)) return null
  const text = cell.textContent.trim()
  return text.startsWith("=") ? { pos: $cell.pos, index: cellPositions(state.doc).indexOf($cell.pos), text } : null
}

const heldKey = new PluginKey<HeldFormula | null>("gridFormula")

const autoParagraph = (schema: Schema, auto: CellAuto): ProseNode => schema.nodes.paragraph!.create(null, schema.nodes[AUTO_NODE]!.create(auto))

const sumAuto = (state: EditorState, pos: number, refs: Reference[]): CellAuto => {
  const held = heldKey.getState(state)
  return { kind: "suma", refs, ...(held?.pos === pos ? { id: held.id, goal: held.goal, check: held.check } : { id: null, goal: null, check: null }) }
}

const writtenSum = (state: EditorState, pos: number, index: number): CellAuto | null => {
  const refs = parseFormula(designOf(state.doc), index, state.doc.nodeAt(pos)!.textContent)
  return refs && sumAuto(state, pos, refs)
}

const replaceCell = (state: EditorState, pos: number, content: ProseNode): Transaction => {
  const tr = state.tr.replaceWith(pos + 1, pos + state.doc.nodeAt(pos)!.nodeSize - 1, content)
  return tr.setSelection(TextSelection.near(tr.doc.resolve(pos + content.nodeSize), -1))
}

const committed = (state: EditorState): Transaction | null => {
  const typed = typedFormula(state)
  const auto = typed && writtenSum(state, typed.pos, typed.index)
  return auto ? replaceCell(state, typed.pos, autoParagraph(state.schema, auto)).setMeta(heldKey, null) : null
}

export const commitFormula = (editor: Editor): void => {
  const tr = committed(editor.state)
  if (tr) editor.view.dispatch(tr)
}

export const placeSum = (editor: Editor, { pos }: TypedFormula, refs: Reference[]): void =>
  editor.view.dispatch(replaceCell(editor.state, pos, autoParagraph(editor.schema, sumAuto(editor.state, pos, refs))).setMeta(heldKey, null))

export const writeCell = (editor: Editor, pos: number, text: string): void =>
  editor.view.dispatch(replaceCell(editor.state, pos, editor.schema.nodes.paragraph!.create(null, editor.schema.text(text))))

export const withTableRepeat = (table: DocumentNode, on: boolean): DocumentNode => ({ ...table, attrs: { ...table.attrs, repeat: on ? { id: newTableKey() } : null } })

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

export const setCellAuto = (editor: Editor, auto: CellAuto): void => fillCells(editor, () => autoParagraph(editor.schema, auto))

export const gridSize = (state: EditorState): { rows: number; columns: number } => {
  if (!isInTable(state)) return { rows: 0, columns: 0 }
  const { map } = selectedRect(state)
  return { rows: map.height, columns: map.width }
}

const LOOK = new Set(["backgroundColor", "textColor", "textAlign", "bold", "italic", "borderStyle"])
const CELLS = new Set(["tableCell", "tableHeader"])

export type CellAlign = "left" | "center" | "right" | "justify"

export const plainTable = ({ marks: _marks, attrs, content, ...node }: DocumentNode): DocumentNode => {
  void _marks
  const kept = Object.fromEntries(Object.entries(attrs ?? {}).filter(([name, value]) => !LOOK.has(name) || (name === "textAlign" && CELLS.has(node.type) && value !== null && value !== "left")))
  return { ...node, ...(Object.keys(kept).length > 0 ? { attrs: kept as DocumentNode["attrs"] } : {}), ...(content ? { content: content.map(plainTable) } : {}) }
}

export const alignCells = (align: CellAlign) => ({ tr, state }: CommandProps): boolean => {
  if (!isInTable(state)) return false
  const rect = selectedRect(state)
  for (const offset of rect.map.cellsInRect(rect)) {
    const pos = rect.tableStart + offset
    tr.setNodeMarkup(pos, undefined, { ...tr.doc.nodeAt(pos)!.attrs, textAlign: align === "left" ? null : align })
  }
  return true
}

const withoutEmptyAlign = (node: DocumentNode): DocumentNode => {
  const { textAlign, ...attrs } = node.attrs ?? {}
  const kept = CELLS.has(node.type) && textAlign === null ? attrs : node.attrs
  return { ...node, ...(kept ? { attrs: kept } : {}), ...(node.content ? { content: node.content.map(withoutEmptyAlign) } : {}) }
}

export const selectLine = (editor: Editor, axis: "column" | "row", index: number): void => {
  const table = editor.state.doc.firstChild
  if (!table || table.type.name !== "table") return
  const map = TableMap.get(table)
  if (axis === "column" ? index >= map.width : index >= map.height) return
  const offset = map.map[axis === "column" ? index : index * map.width]!
  const $cell = editor.state.doc.resolve(1 + offset)
  editor.view.dispatch(editor.state.tr.setSelection(axis === "column" ? CellSelection.colSelection($cell) : CellSelection.rowSelection($cell)))
  editor.view.focus()
}

export const checkCells = (editor: Editor, pos: number): CheckCell[] => {
  const design = designOf(editor.state.doc)
  const own = cellPositions(editor.state.doc).indexOf(pos)
  return placedCells(design).flatMap((placed, index) => {
    if (index === own) return []
    const numbers = tableResponses(placed.cell).filter((response) => response.attrs?.kind === "numero").map((response) => String(response.attrs?.id ?? ""))
    const sums = formulaAutosOf(placed.cell).map((auto) => String(auto.attrs?.id ?? ""))
    return [...numbers, ...sums].filter(Boolean).map((id) => ({ id, label: [cellAddress(placed), cellName(design, id)].filter(Boolean).join(" · ") }))
  })
}

export const gridTable = (editor: Editor): DocumentNode => {
  const document = JSON.parse(JSON.stringify(editor.getJSON())) as DocumentNode
  return withoutEmptyAlign(document.content![0]!)
}

const tidyCells = (state: EditorState): Transaction | null => {
  const { tr, schema, doc } = state
  const used = new Set<string>()
  const changes: Array<{ from: number; to: number; content: ProseNode }> = []
  const chosen = isInTable(state) ? cellAround(state.selection.$head)?.pos : undefined
  let tidied = false
  let index = -1
  doc.descendants((node, pos) => {
    if (node.type.name === "tableRow" && node.attrs.repeat) {
      const repeat = isRepeat(node.attrs.repeat) ? node.attrs.repeat : null
      if (!repeat || used.has(repeat.id)) {
        tidied = true
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, repeat: repeat ? { ...repeat, id: newRowKey() } : null })
      } else used.add(repeat.id)
      return true
    }
    if (node.type.name === AUTO_NODE) {
      const auto = autoAttrs(node.attrs)
      if (auto.kind === "suma" && (!auto.id || used.has(auto.id))) {
        tidied = true
        tr.setNodeMarkup(pos, undefined, { ...auto, id: newSumKey() })
      } else if (auto.id) used.add(auto.id)
      return false
    }
    if (node.type.name !== "tableCell" && node.type.name !== "tableHeader") return true
    index += 1
    const attrs = cellAnswer(node)
    const [from, to] = [pos + 1, pos + node.nodeSize - 1]
    if (!attrs) {
      const sum = pos !== chosen && node.textContent.trim().startsWith("=") && !cellAuto(node) ? writtenSum(state, pos, index) : null
      if (sum) changes.push({ from, to, content: autoParagraph(schema, { ...sum, id: sum.id ?? newSumKey() }) })
      return sum === null
    }
    const alone = node.childCount === 1 && node.firstChild!.childCount === 1
    const fresh = !attrs.id || used.has(attrs.id)
    const id = fresh ? newCellKey() : attrs.id!
    used.add(id)
    if (fresh || !alone) changes.push({ from, to, content: answerParagraph(schema, { ...attrs, id }) })
    return false
  })
  if (changes.length === 0) return tidied ? tr : null
  for (const { from, to, content } of changes.reverse()) tr.replaceWith(from, to, content)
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

const OPEN_FORMULA = /^=\s*(?:suma\s*\([^)]*|.*[+;,(:]\s*)$/i
const LAST_ADDRESS = /[a-z]{1,2}\d{1,3}(?::[a-z]{1,2}\d{1,3})?$/i

const cellPosAt = (view: EditorView, target: EventTarget | null): number | null => {
  const cell = target instanceof Element ? target.closest("td, th") : null
  if (!cell || !view.dom.contains(cell)) return null
  return cellAround(view.state.doc.resolve(view.posAtDOM(cell, 0)))?.pos ?? null
}

const cellIndexAt = (view: EditorView, target: EventTarget | null): number => {
  const pos = cellPosAt(view, target)
  return pos === null ? -1 : cellPositions(view.state.doc).indexOf(pos)
}

const cellEnd = (doc: ProseNode, pos: number): TextSelection => TextSelection.near(doc.resolve(pos + doc.nodeAt(pos)!.nodeSize - 1), -1) as TextSelection

const clickBesideText = (view: EditorView, pos: number, event: MouseEvent): boolean => {
  const { doc, tr } = view.state
  const cell = doc.resolve(pos).parent.inlineContent ? null : cellPosAt(view, event.target)
  if (cell === null) return false
  view.dispatch(tr.setSelection(cellEnd(doc, cell)).setMeta("pointer", true))
  return true
}

const selectBesideText = ({ state }: EditorView, $anchor: ResolvedPos, $head: ResolvedPos): TextSelection | null => {
  const { doc } = state
  const $cell = $head.parent.inlineContent || typeof tableEditingKey.getState(state) === "number" ? null : cellAround($head)
  if (!$cell) return null
  const end = cellEnd(doc, $cell.pos)
  return $anchor.parent.inlineContent && cellAround($anchor)?.pos === $cell.pos ? TextSelection.create(doc, $anchor.pos, end.head) : end
}

const writeAddress = (view: EditorView, from: number, to: number): void => {
  const { state } = view
  const cells = placedCells(designOf(state.doc))
  const [rows, columns] = [[cells[from]!.row, cells[to]!.row], [cells[from]!.column, cells[to]!.column]]
  const [first, last] = [Math.min, Math.max].map((end) => cellAddress({ row: end(...rows), column: end(...columns) }))
  const { $head } = state.selection
  const written = LAST_ADDRESS.exec($head.parent.textBetween(0, $head.parentOffset))?.[0].length ?? 0
  view.dispatch(state.tr.insertText(first === last ? first! : `${first}:${last}`, $head.pos - written, $head.pos))
}

const pointCells = (view: EditorView, event: MouseEvent): boolean => {
  const typed = typedFormula(view.state)
  if (event.button !== 0 || !typed || !OPEN_FORMULA.test(typed.text)) return false
  const from = cellIndexAt(view, event.target)
  if (from < 0 || from === typed.index) return false
  event.preventDefault()
  writeAddress(view, from, from)
  let to = from
  const move = (next: MouseEvent): void => {
    const over = cellIndexAt(view, next.target)
    if (over < 0 || over === to || over === typed.index) return
    to = over
    writeAddress(view, from, to)
  }
  const stop = (): void => {
    document.removeEventListener("mousemove", move)
    document.removeEventListener("mouseup", stop)
  }
  document.addEventListener("mousemove", move)
  document.addEventListener("mouseup", stop)
  return true
}

const editFormula = (view: EditorView, node: ProseNode, nodePos: number): boolean => {
  const { state } = view
  const $cell = node.type.name === AUTO_NODE && view.editable ? cellAround(state.doc.resolve(nodePos)) : null
  if (!$cell) return false
  const { kind, id, goal, check } = autoAttrs(node.attrs)
  const text = kind === "suma" ? formulaText(designOf(state.doc), cellPositions(state.doc).indexOf($cell.pos)).replace(/(?:#¡REF!)?\)$/, "") : "="
  view.dispatch(replaceCell(state, $cell.pos, state.schema.nodes.paragraph!.create(null, state.schema.text(text))).setMeta(heldKey, { pos: $cell.pos, id, goal, check }))
  return true
}

const decorations = (state: EditorState): DecorationSet => {
  const design = designOf(state.doc)
  const placed = placedCells(design)
  const positions = cellPositions(state.doc)
  const outlined = (pos: number, name: string): Decoration => Decoration.node(pos, pos + state.doc.nodeAt(pos)!.nodeSize, { class: name })
  const found: Decoration[] = []
  positions.forEach((pos, index) => {
    const cell = state.doc.nodeAt(pos)!
    if (cellAuto(cell)?.kind !== "suma") return
    const text = formulaText(design, index)
    cell.descendants((node, offset) => {
      if (node.type.name === AUTO_NODE) found.push(Decoration.node(pos + 1 + offset, pos + 1 + offset + node.nodeSize, { "data-formula": text, "aria-label": text }))
    })
  })
  const chosen = state.selection instanceof CellSelection || !isInTable(state) ? undefined : cellAround(state.selection.$head)?.pos
  if (chosen === undefined) return DecorationSet.create(state.doc, found)
  const index = positions.indexOf(chosen)
  const typed = typedFormula(state)
  const summed = typed ? (formulaCells(design, index, typed.text) ?? []).flat() : cellAuto(state.doc.nodeAt(chosen)!)?.kind === "suma" ? sumCells(placed, placed[index]!) : []
  found.push(outlined(chosen, "grid-cell--chosen"))
  if (summed.length > 0) positions.forEach((pos, position) => { if (summed.some(({ row, column }) => row === placed[position]!.row && column === placed[position]!.column)) found.push(outlined(pos, "grid-cell--summed")) })
  return DecorationSet.create(state.doc, found)
}

const GridRules = Extension.create({
  name: "gridRules",
  priority: 1000,
  addProseMirrorPlugins: () => [
    new Plugin<HeldFormula | null>({
      key: heldKey,
      state: {
        init: () => null,
        apply: (tr, held) => {
          const next = tr.getMeta(heldKey) as HeldFormula | null | undefined
          return next === undefined ? held && { ...held, pos: tr.mapping.map(held.pos) } : next
        },
      },
      filterTransaction: (transaction) => !transaction.docChanged || hasCells(transaction.doc),
      appendTransaction: (transactions, _before, state) => (transactions.some((transaction) => transaction.docChanged || transaction.selectionSet) ? tidyCells(state) : null),
      props: {
        decorations,
        handleClick: clickBesideText,
        createSelectionBetween: selectBesideText,
        handleDoubleClickOn: (view, _pos, node, nodePos) => editFormula(view, node, nodePos),
        handleDOMEvents: {
          mousedown: pointCells,
          blur: (view) => {
            const tr = committed(view.state)
            if (tr) view.dispatch(tr)
            return false
          },
        },
      },
    }),
  ],
})

const GridDocument = Node.create({ name: "doc", topNode: true, content: "table" })
const repeatAttribute = { default: null, parseHTML: () => null, rendered: false }
const GridTable = Table.extend({
  addAttributes() {
    return { ...this.parent?.(), repeat: repeatAttribute }
  },
  addNodeView() {
    return ({ node, view }) => new TableView(node, this.options.cellMinWidth, view)
  },
  addProseMirrorPlugins() {
    const plugins = this.parent?.() ?? []
    const { cellMinWidth } = this.options
    return plugins.some((plugin) => plugin.spec.key === columnResizingPluginKey) ? plugins : [columnResizing({ cellMinWidth, defaultCellMinWidth: cellMinWidth }), ...plugins]
  },
  addKeyboardShortcuts() {
    return {
      Tab: () => this.editor.commands.goToNextCell() || (this.editor.can().addRowAfter() && this.editor.chain().addRowAfter().goToNextCell().run()),
      "Shift-Tab": () => this.editor.commands.goToPreviousCell(),
    }
  },
})
const alignAttribute = {
  default: null,
  parseHTML: () => null,
  renderHTML: (attrs: Record<string, unknown>) => (typeof attrs.textAlign === "string" ? { style: `text-align: ${attrs.textAlign}` } : {}),
}
const GridCell = TableCell.extend({
  content: "paragraph+",
  addAttributes() {
    return { ...this.parent?.(), textAlign: alignAttribute }
  },
})
const GridHeader = TableHeader.extend({
  content: "paragraph+",
  addAttributes() {
    return { ...this.parent?.(), textAlign: alignAttribute }
  },
})

const GridResponse = DocumentResponse.extend({
  renderHTML({ node, HTMLAttributes }) {
    const attrs = responseAttrs({ type: RESPONSE_NODE, attrs: node.attrs })
    return ["span", mergeAttributes(HTMLAttributes, { "data-response": JSON.stringify(node.attrs), class: "document-response", contenteditable: "false" }), questionTypeOf(attrs)?.label ?? responseLabel(attrs)]
  },
})

const savedAuto = (text: string | undefined): CellAuto => {
  try {
    const value: unknown = JSON.parse(text ?? "")
    return autoAttrs(typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {})
  } catch {
    return NUMBERING
  }
}

const GridAuto = Node.create({
  name: AUTO_NODE,
  group: "inline",
  inline: true,
  atom: true,
  addAttributes: () => Object.fromEntries(["kind", "id", "refs", "goal", "check"].map((name) => [name, { default: name === "kind" ? "suma" : null, rendered: false }])),
  parseHTML: () => [{ tag: "span[data-auto]", getAttrs: (element) => savedAuto(element.dataset.auto) }],
  renderHTML: ({ node }) => {
    const auto = autoAttrs(node.attrs)
    return ["span", { "data-auto": JSON.stringify(auto), class: "document-auto", contenteditable: "false" }, ...(auto.kind === "numero" ? ["1, 2, 3…"] : [])]
  },
})

const GridRow = TableRow.extend({
  addAttributes() {
    return { ...this.parent?.(), repeat: repeatAttribute }
  },
})

export const gridExtensions = () => [
  StarterKit.configure({ document: false, bold: false, italic: false, underline: false, heading: false, blockquote: false, code: false, codeBlock: false, horizontalRule: false, link: false, strike: false, bulletList: false, orderedList: false, listItem: false, listKeymap: false, trailingNode: false, undoRedo: false, dropcursor: false, gapcursor: false }),
  GridDocument,
  GridTable.configure({ resizable: true, cellMinWidth: 40 }),
  GridRow,
  GridHeader,
  GridCell,
  GridResponse,
  GridAuto,
  GridRules,
]
