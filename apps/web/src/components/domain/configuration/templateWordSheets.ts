import type { Node as WordNode } from "@tiptap/pm/model"
import { Plugin, PluginKey, type EditorState, type Transaction } from "@tiptap/pm/state"

type Xml = { name: string; attributes?: Record<string, string>; elements?: Xml[] }

type MarginRefs = Partial<Record<string, string>>
export type WordSections = {
  list: () => { items: Array<{ address: unknown; headerRefs?: MarginRefs; footerRefs?: MarginRefs }> }
  setHeaderFooterRef: (input: { target: unknown; kind: "header" | "footer"; variant: string; refId: string }) => unknown
}

const [WIDTH, HEIGHT, TURN] = ["w:w", "w:h", "w:orient"] as const
const TWIPS = 1440

const partOf = (section: Xml, name: string): Xml | undefined => section.elements?.find((part) => part.name === name)

const sidesOf = (section: Xml): [number, number] => {
  const size = partOf(section, "w:pgSz")?.attributes
  return [Number(size?.[WIDTH]), Number(size?.[HEIGHT])]
}

const isWide = (section: Xml): boolean => {
  const [width, height] = sidesOf(section)
  return width > height
}

const without = <Value>(values: Record<string, Value>, name: string): Record<string, Value> => Object.fromEntries(Object.entries(values).filter(([key]) => key !== name))

const turned = (section: Xml, wide: boolean): Xml => {
  const copy = structuredClone(section)
  const size = partOf(copy, "w:pgSz")
  if (!size) return copy
  const [short, long] = sidesOf(copy).sort((one, other) => one - other)
  size.attributes = { ...without(size.attributes ?? {}, TURN), [WIDTH]: String(wide ? long : short), [HEIGHT]: String(wide ? short : long), ...(wide ? { [TURN]: "landscape" } : {}) }
  return copy
}

const signature = ({ name, attributes = {}, elements = [] }: Xml): string =>
  JSON.stringify([name, Object.entries(attributes).sort(([one], [other]) => one.localeCompare(other)), elements.map(signature).sort()])

const sameSheet = (one: Xml, other: Xml): boolean => signature(turned(one, false)) === signature(turned(other, false))

const breakOf = (block: WordNode): Xml | null => (block.type.name === "paragraph" ? ((block.attrs.paragraphProperties as { sectPr?: Xml } | null)?.sectPr ?? null) : null)

const endOf = (doc: WordNode, index: number): number => {
  let end = index
  while (end < doc.childCount && breakOf(doc.child(end)) === null) end++
  return end
}

const sheetOf = (doc: WordNode, index: number): Xml | null => {
  const end = endOf(doc, index)
  return end < doc.childCount ? breakOf(doc.child(end)) : ((doc.attrs.bodySectPr as Xml | null | undefined) ?? null)
}

const positionOf = (doc: WordNode, index: number): number => {
  let position = 0
  for (let block = 0; block < index; block++) position += doc.child(block).nodeSize
  return position
}

const withBreak = (attrs: Record<string, unknown>, section: Xml | null): Record<string, unknown> => {
  const properties = without((attrs.paragraphProperties ?? {}) as Record<string, unknown>, "sectPr")
  const margins = section === null ? undefined : partOf(section, "w:pgMar")?.attributes
  const inches = (side: string): number | null => (margins?.[`w:${side}`] === undefined ? null : Number(margins[`w:${side}`]) / TWIPS)
  return {
    ...attrs,
    paragraphProperties: section === null ? properties : { ...properties, sectPr: section },
    pageBreakSource: section === null ? null : "sectPr",
    sectionMargins: section === null ? null : Object.fromEntries(["top", "right", "bottom", "left", "header", "footer"].map((side) => [side, inches(side)])),
  }
}

const putBreak = (tr: Transaction, doc: WordNode, index: number, section: Xml | null): void => {
  const block = doc.child(index)
  tr.setNodeMarkup(positionOf(doc, index), undefined, withBreak(block.attrs, section), block.marks)
}

const isParagraph = (block: WordNode | null): block is WordNode => block?.type.name === "paragraph"
const isBlank = (block: WordNode | null): boolean => isParagraph(block) && block.textContent === "" && block.content.size === 0

const selected = ({ doc, selection: { $from, $to } }: EditorState): [number, number] => {
  const first = Math.min($from.index(0), doc.childCount - 1)
  const last = $to.depth === 0 ? $to.index(0) - 1 : $to.index(0)
  return [first, Math.max(first, Math.min(last, doc.childCount - 1))]
}

export const isWideSheet = (state: EditorState): boolean => {
  const sheet = sheetOf(state.doc, selected(state)[0])
  return sheet !== null && isWide(sheet)
}

const widen = (state: EditorState, sheet: Xml): Transaction => {
  const { doc, tr, schema } = state
  const [first, last] = selected(state)
  const paragraph = (section: Xml | null): WordNode => schema.nodes.paragraph!.create(section === null ? null : withBreak({}, section))
  const follower = last + 1 < doc.childCount ? doc.child(last + 1) : null
  const end = !isParagraph(doc.child(last)) && isBlank(follower) ? last + 1 : last
  const wide = turned(sheetOf(doc, last)!, true)
  const next = breakOf(doc.child(end)) === null ? null : sheetOf(doc, end + 1)
  const close = positionOf(doc, end + 1)
  const isFinal = end === doc.childCount - 1
  if (isParagraph(doc.child(end))) {
    if (isFinal) tr.insert(close, paragraph(null))
    putBreak(tr, doc, end, next !== null && isWide(next) && sameSheet(next, wide) ? null : wide)
  } else {
    tr.insert(close, isFinal ? [paragraph(wide), paragraph(null)] : [paragraph(wide)])
  }
  for (let index = end - 1; index >= first; index--) if (breakOf(doc.child(index)) !== null) putBreak(tr, doc, index, null)
  if (first === 0) return tr
  const before = doc.child(first - 1)
  const closing = breakOf(before)
  if (closing !== null) {
    if (isWide(closing) && sameSheet(closing, wide)) putBreak(tr, doc, first - 1, null)
  } else if (isParagraph(before)) putBreak(tr, doc, first - 1, structuredClone(sheet))
  else tr.insert(positionOf(doc, first), paragraph(structuredClone(sheet)))
  return tr
}

const straighten = (state: EditorState, sheet: Xml): Transaction | null => {
  const { doc, tr } = state
  const [index] = selected(state)
  const end = endOf(doc, index)
  if (end === doc.childCount) return null
  const tall = turned(sheet, false)
  const next = sheetOf(doc, end + 1)
  putBreak(tr, doc, end, next !== null && !isWide(next) && sameSheet(next, tall) ? null : tall)
  for (let before = index - 1; before >= 0; before--) {
    const closing = breakOf(doc.child(before))
    if (closing === null) continue
    if (!isWide(closing) && sameSheet(closing, tall)) putBreak(tr, doc, before, null)
    break
  }
  return tr
}

export const turnSheet = (state: EditorState): Transaction | null => {
  const sheet = sheetOf(state.doc, selected(state)[0])
  if (sheet === null) return null
  const tr = isWide(sheet) ? straighten(state, sheet) : widen(state, sheet)
  return tr?.setMeta("inputType", "programmatic").setMeta("skipTrackChanges", true).setMeta("forceUpdatePagination", true) ?? null
}

export type PageBreakEditor = {
  state: EditorState
  dispatch: (transaction: Transaction) => void
  commands: {
    setTextSelection: (range: { from: number; to: number }) => boolean
    insertPageBreak: () => boolean
    splitRunToParagraph?: () => boolean
    splitBlock: () => boolean
  }
}

export const breakPage = (editor: PageBreakEditor): void => {
  const { state } = editor
  const { $to } = state.selection
  const depthOf = (name: string): number | undefined => Array.from({ length: $to.depth }, (_, index) => index + 1).find((depth) => $to.node(depth).type.name === name)
  const table = depthOf("table")
  if (table !== undefined) {
    const { paragraph, run, hardBreak } = state.schema.nodes
    const jump = hardBreak!.create({ pageBreakType: "page" })
    editor.dispatch(state.tr.insert($to.before(table), paragraph!.create(null, run ? run.create(null, jump) : jump)))
    return
  }
  const field = depthOf("structuredContent")
  const place = field === undefined ? $to.pos : state.doc.textBetween($to.start(field), $to.pos) === "" ? $to.before(field) : $to.after(field)
  if (!state.selection.empty || place !== $to.pos) editor.commands.setTextSelection({ from: place, to: place })
  if (state.doc.textBetween(0, place) === "" && $to.index(0) === 0) editor.commands.splitBlock()
  editor.commands.insertPageBreak()
  if (!editor.commands.splitRunToParagraph?.()) editor.commands.splitBlock()
}

export const pageBreakKey = (onPress: () => void): Plugin =>
  new Plugin({
    key: new PluginKey("salto"),
    props: {
      handleKeyDown: (_view, event) => {
        if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return false
        onPress()
        return true
      },
    },
  })

export const repeatMargins = (sections: WordSections): void => {
  const seen = { header: new Map<string, string>(), footer: new Map<string, string>() }
  for (const section of sections.list().items) {
    for (const kind of ["header", "footer"] as const) {
      const own = section[`${kind}Refs`] ?? {}
      for (const [variant, refId] of seen[kind]) if (own[variant] === undefined) sections.setHeaderFooterRef({ target: section.address, kind, variant, refId })
      for (const [variant, refId] of Object.entries(own)) if (refId !== undefined) seen[kind].set(variant, refId)
    }
  }
}

export const singleBreaks = (): Plugin =>
  new Plugin({
    key: new PluginKey("hojas"),
    appendTransaction: (transactions, _before, { doc, tr }) => {
      if (!transactions.some((transaction) => transaction.docChanged)) return null
      for (let index = 0; index + 1 < doc.childCount; index++) {
        const section = breakOf(doc.child(index))
        if (section !== null && section === breakOf(doc.child(index + 1))) putBreak(tr, doc, index, null)
      }
      return tr.docChanged ? tr : null
    },
  })
