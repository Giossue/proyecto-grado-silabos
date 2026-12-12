import { isTable } from "@silabos/shared/lib/responseTable"
import { sheetTable, splitCellKey } from "@silabos/shared/lib/sheetTable"
import { gridCells, samePlace, withCellAligns, type CellAlign, type CellPlace, type GridCell } from "@silabos/shared/lib/tableAlignment"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { documentNodeSchema, formQuestions, type TemplateForm } from "@silabos/shared/schemas/templateForm"
import type { Document, Element } from "@xmldom/xmldom"
import JSZip from "jszip"
import { ALIGNMENTS, closest, PARAGRAPH_ORDER, put, word } from "../documents/docx/filledDocx"
import { isRecord } from "./phpValues"
import { BODY, controlsOf, elementsOf, fieldOf, marginParts, rewritten, tableQuestion, WORD, wordChild, wordValue, xmlOf } from "./templateDocx"

export type TableGrids = Record<string, DocumentNode>
export type SheetAlignChanges = { changes: Record<string, GridCell[]>; mismatched: string[] }

type WordCell = CellPlace & { element: Element }
type MappedCell = { element: Element; cell: GridCell }
type DrawnTable = { table: Element; question: string; grid: DocumentNode }

const READ_ALIGNS: Record<string, CellAlign> = { center: "center", right: "right", end: "right", both: "justify", distribute: "justify" }
const LEFT = "left"

export function tableGrids(form: TemplateForm): TableGrids {
  return Object.fromEntries(formQuestions(form).flatMap(({ question }) => (question.tipo === "tabla" ? [[question.clave, question.ajustes.cuadricula] as const] : [])))
}

const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])

function draftGrid(question: unknown): [string, DocumentNode] | null {
  if (!isRecord(question) || question.tipo !== "tabla" || typeof question.clave !== "string" || !isRecord(question.ajustes)) return null
  const grid = documentNodeSchema.safeParse(question.ajustes.cuadricula)
  return grid.success && isTable(grid.data) ? [question.clave, grid.data] : null
}

export function draftGrids(form: unknown): TableGrids {
  const questions = listOf(isRecord(form) ? form.secciones : null).flatMap((section) => listOf(isRecord(section) ? section.preguntas : null))
  return Object.fromEntries(questions.map(draftGrid).filter((grid) => grid !== null))
}

function childrenNamed(parent: Element, name: string): Element[] {
  const found: Element[] = []
  for (let node = parent.firstChild; node !== null; node = node.nextSibling) {
    const child = node as Element
    if (child.nodeType === 1 && child.namespaceURI === WORD && child.localName === name) found.push(child)
  }
  return found
}

function propertyOf(element: Element, holder: string, name: string): Element | null {
  const properties = wordChild(element, holder)
  return properties === null ? null : wordChild(properties, name)
}

function wholeValue(element: Element | null, fallback: number): number {
  const value = Number(wordValue(element))
  return Number.isInteger(value) && value > 0 ? value : fallback
}

function wordCells(table: Element): WordCell[] {
  const cells: WordCell[] = []
  childrenNamed(table, "tr").forEach((line, row) => {
    let column = wholeValue(propertyOf(line, "trPr", "gridBefore"), 0)
    for (const element of childrenNamed(line, "tc")) {
      const colspan = wholeValue(propertyOf(element, "tcPr", "gridSpan"), 1)
      const merge = propertyOf(element, "tcPr", "vMerge")
      const above = merge !== null && wordValue(merge) !== "restart" ? cells.find((cell) => cell.column === column && cell.colspan === colspan && cell.row + cell.rowspan === row) : undefined
      if (above !== undefined) above.rowspan++
      else cells.push({ element, row, column, rowspan: 1, colspan })
      column += colspan
    }
  })
  return cells
}

function keyedCells(question: string, grid: DocumentNode, cells: GridCell[]): Map<string, GridCell> {
  const keyed = new Map<string, GridCell>()
  for (const { fila, columna, filas, columnas, renglones } of sheetTable(question, grid).celdas) {
    const cell = cells.find((other) => samePlace(other, { row: fila, column: columna, rowspan: filas, colspan: columnas }))
    for (const piece of renglones.flat()) if (cell !== undefined && "clave" in piece && !keyed.has(piece.clave)) keyed.set(piece.clave, cell)
  }
  return keyed
}

function tagsIn(element: Element, question: string): string[] {
  return controlsOf(element).flatMap((control) => {
    const field = closest(control, "tc") === element ? fieldOf(control) : null
    return field?.origen === "formulario" && splitCellKey(field.clave)?.question === question ? [field.clave] : []
  })
}

function mappedCells({ table, question, grid }: DrawnTable): { mapped: MappedCell[]; matches: boolean } {
  const cells = gridCells(grid)
  const drawn = wordCells(table)
  const matches = drawn.length === cells.length && cells.every((cell) => drawn.some((other) => samePlace(other, cell)))
  const keyed = keyedCells(question, grid, cells)
  const mapped = drawn.flatMap(({ element, ...place }) => {
    const tagged = tagsIn(element, question)
      .map((key) => keyed.get(key))
      .find((cell) => cell !== undefined)
    const cell = tagged ?? (matches ? cells.find((other) => samePlace(other, place)) : undefined)
    return cell === undefined ? [] : [{ element, cell }]
  })
  return { mapped, matches }
}

function drawnTables(xml: Document, grids: TableGrids): DrawnTable[] {
  return elementsOf(xml, "tbl").flatMap((table) => {
    const question = tableQuestion(table)
    return question !== null && Object.hasOwn(grids, question) ? [{ table, question, grid: grids[question]! }] : []
  })
}

function paragraphsOf(cell: Element): Element[] {
  return elementsOf(cell, "p").filter((paragraph) => closest(paragraph, "tc") === cell)
}

function aligned(paragraph: Element, align: CellAlign | null, xml: Document): boolean {
  const properties = wordChild(paragraph, "pPr")
  const held = properties === null ? null : wordChild(properties, "jc")
  const wanted = align === null ? LEFT : ALIGNMENTS[align]!
  if (held !== null && wordValue(held) === wanted) return false
  put(properties ?? (paragraph.insertBefore(word(xml, "pPr"), paragraph.firstChild) as Element), PARAGRAPH_ORDER, word(xml, "jc", { val: wanted }))
  return true
}

function alignedTables(xml: Document, grids: TableGrids): boolean {
  let changed = false
  for (const drawn of drawnTables(xml, grids)) {
    for (const { element, cell } of mappedCells(drawn).mapped) for (const paragraph of paragraphsOf(element)) changed = aligned(paragraph, cell.align, xml) || changed
  }
  return changed
}

export function withTableAligns(bytes: Buffer, grids: TableGrids): Promise<Buffer> {
  return Object.keys(grids).length === 0 ? Promise.resolve(bytes) : rewritten(bytes, (xml) => alignedTables(xml, grids))
}

function paragraphAlign(paragraph: Element): CellAlign | null {
  const value = wordValue(propertyOf(paragraph, "pPr", "jc"))
  return Object.hasOwn(READ_ALIGNS, value) ? READ_ALIGNS[value]! : null
}

function readAlign(cell: Element, opened: CellAlign | null): CellAlign | null {
  const differing = paragraphsOf(cell)
    .map(paragraphAlign)
    .find((align) => align !== opened)
  return differing === undefined ? opened : differing
}

async function partsOf(bytes: Buffer): Promise<Document[]> {
  const zip = await JSZip.loadAsync(bytes).catch(() => null)
  if (zip === null || zip.file(BODY) === null) return []
  const parts = await Promise.all([BODY, ...marginParts(zip)].map(async (part) => xmlOf(await zip.file(part)!.async("string"))))
  return parts.filter((xml): xml is Document => xml !== null)
}

export async function sheetAlignChanges(bytes: Buffer, grids: TableGrids): Promise<SheetAlignChanges> {
  const read = new Map<string, Map<string, { cell: GridCell; aligns: Array<CellAlign | null> }>>()
  const mismatched = new Set<string>()
  for (const xml of await partsOf(bytes)) {
    for (const drawn of drawnTables(xml, grids)) {
      const { mapped, matches } = mappedCells(drawn)
      if (!matches) mismatched.add(drawn.question)
      const cells = read.get(drawn.question) ?? new Map()
      read.set(drawn.question, cells)
      for (const { element, cell } of mapped) {
        const place = `${cell.row}:${cell.column}`
        const entry = cells.get(place) ?? { cell, aligns: [] }
        entry.aligns.push(readAlign(element, cell.align))
        cells.set(place, entry)
      }
    }
  }
  const changes = [...read].flatMap(([question, cells]) => {
    const changed = [...cells.values()].flatMap(({ cell, aligns }) => {
      const sheet = aligns.find((align) => align !== cell.align)
      return sheet === undefined ? [] : [{ ...cell, align: sheet }]
    })
    return changed.length === 0 ? [] : [[question, changed] as const]
  })
  return { changes: Object.fromEntries(changes), mismatched: [...mismatched] }
}

export async function drawnFormTables(bytes: Buffer): Promise<string[]> {
  const questions = (await partsOf(bytes)).flatMap((xml) => elementsOf(xml, "tbl").flatMap((table) => tableQuestion(table) ?? []))
  return [...new Set(questions)]
}

export function withSheetAligns(form: TemplateForm, changes: Record<string, GridCell[]>): TemplateForm {
  return {
    ...form,
    secciones: form.secciones.map((section) => ({
      ...section,
      preguntas: section.preguntas.map((question) =>
        question.tipo === "tabla" && Object.hasOwn(changes, question.clave) ? { ...question, ajustes: { ...question.ajustes, cuadricula: withCellAligns(question.ajustes.cuadricula, changes[question.clave]!) } } : question,
      ),
    })),
  }
}
