import type { CSSProperties } from "react"
import { isObject } from "@/lib/templateCode"
import { withProperty, type JsonObject } from "@/lib/templateSchema"
import type { FixedCell, FixedPart, FixedQuestion } from "@silabos/shared/schemas/template"

export type LayoutCell = JsonObject
export type LayoutRow = JsonObject
export type LayoutTable = JsonObject
export type FieldInfo = { key: string; path: string; title: string; kind: "leaf" | "choice" | "list" | "group"; numeric: boolean; options: Array<[string, string]>; fields: FieldInfo[] }
export type Scope = { fields: FieldInfo[]; resolved: boolean }
export type DesignTable = { path: number[]; where: string; scope: Scope; label: string; notes: string[] }
export type Placed = { row: number; index: number; col: number; colSpan: number; rowSpan: number }
export type Placement = { cells: Placed[]; columns: number; at: (row: number, col: number) => Placed | null }
export type CellKind = "texto" | "vacia" | "campo" | "opcion" | "contador" | "suma" | "conteo" | "numeracion" | "variable" | "contenido" | "otro"
export type Choice = { value: string; label: string }
export type ScopeChoices = { values: Choice[]; choices: Array<Choice & { options: Choice[] }>; lists: Choice[]; sums: Choice[] }
export type StyleCatalog = { colores: Record<string, unknown> | unknown[]; estilos: Record<string, unknown> | unknown[] }
export type LayoutErrors = { cells: Record<string, string[]>; rows: Record<string, string[]>; rest: string[] }

export const EDITABLE_KINDS: Array<{ kind: CellKind; label: string }> = [
  { kind: "texto", label: "Texto" },
  { kind: "vacia", label: "Vacía" },
  { kind: "campo", label: "Campo" },
  { kind: "opcion", label: "Opción con marca" },
  { kind: "contador", label: "Contador" },
  { kind: "suma", label: "Suma" },
  { kind: "conteo", label: "Conteo" },
  { kind: "numeracion", label: "Número de fila" },
  { kind: "variable", label: "Variable" },
]
export const READONLY_KINDS: Record<string, string> = { contenido: "Texto con datos", otro: "Otro contenido" }

const CONTENT_KEYS = ["texto", "contenido", "campo", "opcion", "marca", "propiedad", "elemento", "numeracion", "contador", "suma", "conteo", "variable", "lista", "salto_de_linea", "respuesta", "id", "opciones", "valor", "obligatoria", "ayuda", "max_caracteres", "min_elecciones", "max_elecciones", "mostrar_como", "mostrar_si", "opciones_propias"]
const NUMERIC_TYPES = ["número", "horas", "number", "integer"]
const YES_NO: Array<[string, string]> = [["si", "Sí"], ["no", "No"]]
const NEW_CELL: LayoutCell = { texto: "" }

const text = (value: unknown): string => (typeof value === "string" ? value : "")
const objects = (value: unknown): JsonObject[] => (Array.isArray(value) ? value.filter(isObject) : [])
const span = (cell: LayoutCell, name: "columnas_combinadas" | "filas_combinadas"): number => {
  const value = Number(cell[name] ?? 1)
  return Number.isInteger(value) && value > 1 ? value : 1
}
const optionsOf = (value: unknown): Array<[string, string]> => (isObject(value) ? Object.entries(value).map(([key, label]) => [key, text(label) || key]) : [])

function fieldOf(key: string, raw: unknown, prefix: string): FieldInfo {
  const path = prefix ? `${prefix}.${key}` : key
  const base = { key, path, title: key, kind: "leaf" as FieldInfo["kind"], numeric: false, options: [] as Array<[string, string]>, fields: [] as FieldInfo[] }
  if (typeof raw === "string") return { ...base, numeric: NUMERIC_TYPES.includes(raw), ...(raw === "sí/no" ? { kind: "choice" as const, options: YES_NO } : {}) }
  if (!isObject(raw)) return base
  const title = text(raw.titulo) || text(raw.title) || key
  const type = text(raw.tipo) || text(raw.type)
  if (type === "lista" || type === "array" || raw.columnas !== undefined) {
    const items = isObject(raw.items) ? raw.items.properties : undefined
    return { ...base, title, kind: "list", fields: fieldsOf(raw.campos ?? raw.columnas ?? items, "") }
  }
  if (type === "grupo" || type === "object" || (type === "" && raw.campos !== undefined)) return { ...base, title, kind: "group", fields: fieldsOf(raw.campos ?? raw.properties, path) }
  if (type === "sí/no") return { ...base, title, kind: "choice", options: YES_NO }
  if (raw.opciones !== undefined) return { ...base, title, kind: "choice", options: optionsOf(raw.opciones) }
  if (Array.isArray(raw.options)) return { ...base, title, kind: "choice", options: objects(raw.options).map((item) => [text(item.value), text(item.label) || text(item.value)]) }
  return { ...base, title, numeric: NUMERIC_TYPES.includes(type) }
}

export function fieldsOf(campos: unknown, prefix = ""): FieldInfo[] {
  return isObject(campos) ? Object.entries(campos).map(([key, raw]) => fieldOf(key, raw, prefix)) : []
}

const flat = (fields: FieldInfo[]): FieldInfo[] => fields.flatMap((field) => (field.kind === "group" ? [field, ...flat(field.fields)] : [field]))

export function fieldAt(scope: Scope, path: string): FieldInfo | null {
  return flat(scope.fields).find((field) => field.path === path) ?? null
}

export function scopeIn(scope: Scope, list: unknown): Scope {
  const field = typeof list === "string" ? fieldAt(scope, list) : null
  return field?.kind === "list" ? { fields: field.fields, resolved: scope.resolved } : { fields: [], resolved: false }
}

export function scopeChoices(scope: Scope): ScopeChoices {
  const all = flat(scope.fields)
  const lists = all.filter((field) => field.kind === "list")
  return {
    values: all.filter((field) => field.kind === "leaf" || field.kind === "choice").map((field) => ({ value: field.path, label: field.title })),
    choices: all.filter((field) => field.kind === "choice").map((field) => ({ value: field.path, label: field.title, options: field.options.map(([value, label]) => ({ value, label })) })),
    lists: lists.map((field) => ({ value: field.path, label: field.title })),
    sums: lists.flatMap((list) => flat(list.fields).filter((field) => field.kind === "leaf" && field.numeric).map((field) => ({ value: `${list.path}.*.${field.path}`, label: `${field.title} de ${list.title}` }))),
  }
}

function directiveScope(scope: Scope, node: JsonObject, key: string): Scope {
  if (node.alias !== undefined) return { fields: [], resolved: false }
  return node[key] === undefined ? scope : scopeIn(scope, node[key])
}

export function designTables(code: JsonObject): DesignTable[] {
  const found: DesignTable[] = []
  const walk = (nodes: unknown, path: number[], where: string, scope: Scope, notes: string[]): void => {
    ;(Array.isArray(nodes) ? nodes : []).forEach((node: unknown, index) => {
      if (!isObject(node)) return
      const at = [...path, index]
      const here = `${where}.${index}`
      const own = node.visible_si !== undefined ? [...notes, "Se muestra solo si se cumple una condición"] : notes
      if (node.tipo === "tabla") {
        const tableScope = directiveScope(scope, node, "repetir_por")
        const repeated = typeof node.repetir_por === "string" ? [...own, `La tabla se repite por «${node.repetir_por}»`] : own
        found.push({ path: at, where: here, scope: tableScope, label: `Tabla ${found.length + 1}`, notes: repeated })
        return
      }
      if (node.tipo === "repeticion") walk(node.contenido, at, `${here}.contenido`, directiveScope(scope, node, "por"), [...own, `Se repite por «${text(node.por)}»`])
      if (node.tipo === "grupo") walk(node.contenido, at, `${here}.contenido`, scope, own)
    })
  }
  walk(code["diseño"], [], "diseño", { fields: fieldsOf(code.campos), resolved: true }, [])
  return found
}

const listed = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])

export function tableAt(code: JsonObject, path: number[]): LayoutTable | null {
  let node: unknown = null
  let nodes = listed(code["diseño"])
  for (const index of path) {
    node = nodes[index]
    nodes = isObject(node) ? listed(node.contenido) : []
  }
  return isObject(node) && node.tipo === "tabla" ? node : null
}

export function withTable(code: JsonObject, path: number[], table: LayoutTable): JsonObject {
  const replace = (nodes: unknown, depth: number): unknown[] =>
    (Array.isArray(nodes) ? nodes : []).map((node, index) => {
      if (index !== path[depth]) return node
      if (depth === path.length - 1) return table
      return isObject(node) ? withProperty(node, "contenido", replace(node.contenido, depth + 1)) : node
    })
  return withProperty(code, "diseño", replace(code["diseño"], 0))
}

export const rowsOf = (table: LayoutTable): LayoutRow[] => objects(table.filas)
export const cellsOf = (row: LayoutRow | undefined): LayoutCell[] => objects(row?.celdas)

export function placeCells(rows: LayoutRow[]): Placement {
  const taken: boolean[][] = []
  const cells: Placed[] = []
  rows.forEach((row, r) => {
    let col = 0
    cellsOf(row).forEach((cell, index) => {
      while (taken[r]?.[col]) col += 1
      const placed = { row: r, index, col, colSpan: span(cell, "columnas_combinadas"), rowSpan: Math.min(span(cell, "filas_combinadas"), rows.length - r) }
      cells.push(placed)
      for (let down = 0; down < placed.rowSpan; down += 1) for (let across = 0; across < placed.colSpan; across += 1) (taken[r + down] ??= [])[col + across] = true
      col += placed.colSpan
    })
  })
  const columns = Math.max(0, ...cells.map((cell) => cell.col + cell.colSpan))
  const at = (row: number, col: number): Placed | null => cells.find((cell) => row >= cell.row && row < cell.row + cell.rowSpan && col >= cell.col && col < cell.col + cell.colSpan) ?? null
  return { cells, columns, at }
}

export function tableWidths(rows: LayoutRow[]): number[] | null {
  for (const row of rows) {
    for (const cell of cellsOf(row)) {
      const widths = cell.anchos
      const colSpan = span(cell, "columnas_combinadas")
      if (Array.isArray(widths) && widths.length === colSpan && colSpan > 1 && widths.every((width) => typeof width === "number" && width > 0)) return widths as number[]
    }
  }
  return null
}

export function cellKind(cell: LayoutCell): CellKind {
  if (cell.contenido !== undefined) return "contenido"
  if (["propiedad", "elemento", "respuesta", "salto_de_linea"].some((key) => cell[key] !== undefined)) return "otro"
  if (typeof cell.campo === "string") return typeof cell.opcion === "string" ? "opcion" : "campo"
  if (cell.numeracion === true) return "numeracion"
  if (typeof cell.contador === "string") return "contador"
  if (typeof cell.suma === "string") return "suma"
  if (typeof cell.conteo === "string") return "conteo"
  if (typeof cell.variable === "string") return "variable"
  if (cell.texto !== undefined) return "texto"
  return "vacia"
}

export const editableKind = (kind: CellKind): boolean => kind !== "contenido" && kind !== "otro"

export function withContent(cell: LayoutCell, content: JsonObject): LayoutCell {
  const rest = Object.fromEntries(Object.entries(cell).filter(([key]) => !CONTENT_KEYS.includes(key)))
  return { ...content, ...rest }
}

export function withCellProperty(cell: LayoutCell, name: string, value: unknown): LayoutCell {
  return withProperty(cell, name, value)
}

export function counterNames(table: LayoutTable): string[] {
  return [...new Set(rowsOf(table).flatMap((row) => cellsOf(row)).map((cell) => cell.contador).filter((name): name is string => typeof name === "string"))]
}

export function kindContent(kind: CellKind, cell: LayoutCell, choices: ScopeChoices, counters: string[], variables: Choice[]): JsonObject {
  switch (kind) {
    case "texto":
      return { texto: typeof cell.texto === "string" ? cell.texto : "" }
    case "campo":
      return { campo: choices.values[0]?.value ?? "" }
    case "opcion": {
      const first = choices.choices[0]
      return { campo: first?.value ?? "", opcion: first?.options[0]?.value ?? "" }
    }
    case "contador":
      return { contador: counters[0] ?? "contador_1" }
    case "suma":
      return { suma: choices.sums[0]?.value ?? "" }
    case "conteo":
      return { conteo: choices.lists[0]?.value ?? "" }
    case "numeracion":
      return { numeracion: true }
    case "variable":
      return { variable: variables[0]?.value ?? "" }
    case "contenido":
      return { contenido: [{ texto: typeof cell.texto === "string" ? cell.texto : "" }] }
    default:
      return {}
  }
}

const setCells = (table: LayoutTable, rows: LayoutCell[][]): LayoutTable =>
  withProperty(table, "filas", rowsOf(table).map((row, index) => withProperty(row, "celdas", rows[index] ?? [])))

const grid = (table: LayoutTable): LayoutCell[][] => rowsOf(table).map((row) => [...cellsOf(row)])

const withSpan = (cell: LayoutCell, name: "columnas_combinadas" | "filas_combinadas", value: number): LayoutCell => withProperty(cell, name, value > 1 ? value : undefined)

const firstIndex = (placement: Placement, row: number, col: number): number => placement.cells.filter((cell) => cell.row === row && cell.col < col).length

const widthsOf = (cell: LayoutCell): number[] | null => (Array.isArray(cell.anchos) && cell.anchos.length === span(cell, "columnas_combinadas") ? (cell.anchos as number[]) : null)

const blankLike = (cell: LayoutCell | undefined): LayoutCell => {
  const keep = cell ? Object.fromEntries(["estilo", "alineacion", "orientacion_texto"].filter((key) => cell[key] !== undefined).map((key) => [key, cell[key]])) : {}
  return { ...NEW_CELL, ...keep }
}

export function updateCell(table: LayoutTable, row: number, index: number, cell: LayoutCell): LayoutTable {
  const rows = grid(table)
  if (!rows[row]?.[index]) return table
  rows[row]![index] = cell
  return setCells(table, rows)
}

export function updateRow(table: LayoutTable, row: number, change: (row: LayoutRow) => LayoutRow): LayoutTable {
  return withProperty(table, "filas", rowsOf(table).map((item, index) => (index === row ? change(item) : item)))
}

export function canMergeRight(table: LayoutTable, row: number, index: number): Placed | null {
  const placement = placeCells(rowsOf(table))
  const own = placement.cells.find((cell) => cell.row === row && cell.index === index)
  if (!own) return null
  const next = placement.cells.find((cell) => cell.row === row && cell.col === own.col + own.colSpan)
  return next && next.rowSpan === own.rowSpan ? next : null
}

export function canMergeDown(table: LayoutTable, row: number, index: number): Placed | null {
  const placement = placeCells(rowsOf(table))
  const own = placement.cells.find((cell) => cell.row === row && cell.index === index)
  if (!own) return null
  const below = placement.cells.find((cell) => cell.row === own.row + own.rowSpan && cell.col === own.col)
  return below && below.colSpan === own.colSpan ? below : null
}

export function mergeRight(table: LayoutTable, row: number, index: number): LayoutTable {
  const next = canMergeRight(table, row, index)
  if (!next) return table
  const rows = grid(table)
  const own = rows[row]![index]!
  const other = rows[row]![next.index]!
  const total = span(own, "columnas_combinadas") + span(other, "columnas_combinadas")
  const left = widthsOf(own)
  const right = widthsOf(other)
  let merged = withSpan(own, "columnas_combinadas", total)
  if (left || right) merged = withProperty(merged, "anchos", [...(left ?? Array(span(own, "columnas_combinadas")).fill(100)), ...(right ?? Array(span(other, "columnas_combinadas")).fill(100))])
  rows[row]![index] = merged
  rows[row]!.splice(next.index, 1)
  return setCells(table, rows)
}

export function mergeDown(table: LayoutTable, row: number, index: number): LayoutTable {
  const below = canMergeDown(table, row, index)
  if (!below) return table
  const rows = grid(table)
  const own = rows[row]![index]!
  rows[row]![index] = withSpan(own, "filas_combinadas", span(own, "filas_combinadas") + span(rows[below.row]![below.index]!, "filas_combinadas"))
  rows[below.row]!.splice(below.index, 1)
  return setCells(table, rows)
}

export function splitCell(table: LayoutTable, row: number, index: number): LayoutTable {
  const placement = placeCells(rowsOf(table))
  const own = placement.cells.find((cell) => cell.row === row && cell.index === index)
  if (!own || (own.colSpan === 1 && own.rowSpan === 1)) return table
  const rows = grid(table)
  const cell = rows[row]![index]!
  const widths = widthsOf(cell)
  const piece = (across: number): LayoutCell => {
    const blank = blankLike(cell)
    return widths && own.colSpan > 1 ? { ...blank, anchos: [widths[across]!] } : blank
  }
  let first = withSpan(withSpan(cell, "columnas_combinadas", 1), "filas_combinadas", 1)
  if (widths && own.colSpan > 1) first = withProperty(first, "anchos", [widths[0]!])
  rows[row]![index] = first
  rows[row]!.splice(index + 1, 0, ...Array.from({ length: own.colSpan - 1 }, (_, across) => piece(across + 1)))
  for (let down = 1; down < own.rowSpan; down += 1) {
    const at = firstIndex(placement, row + down, own.col)
    rows[row + down]!.splice(at, 0, ...Array.from({ length: own.colSpan }, (_, across) => piece(across)))
  }
  return setCells(table, rows)
}

export function insertRow(table: LayoutTable, at: number, reference: number): LayoutTable {
  const source = rowsOf(table)
  const placement = placeCells(source)
  const rows = grid(table)
  const covered = new Set<number>()
  for (const cell of placement.cells) {
    if (cell.row < at && cell.row + cell.rowSpan > at) {
      rows[cell.row]![cell.index] = withSpan(rows[cell.row]![cell.index]!, "filas_combinadas", cell.rowSpan + 1)
      for (let across = 0; across < cell.colSpan; across += 1) covered.add(cell.col + across)
    }
  }
  const fresh: LayoutCell[] = []
  for (let col = 0; col < Math.max(placement.columns, 1); ) {
    if (covered.has(col)) {
      col += 1
      continue
    }
    const near = placement.at(reference, col)
    const blank = blankLike(near ? rows[near.row]![near.index] : undefined)
    const width = near && near.row === reference && near.col === col ? near.colSpan : 1
    const free = Array.from({ length: width }, (_, across) => col + across).every((column) => !covered.has(column))
    const colSpan = free ? width : 1
    fresh.push(withSpan(blank, "columnas_combinadas", colSpan))
    col += colSpan
  }
  const next = setCells(table, rows)
  const filas = rowsOf(next)
  filas.splice(at, 0, { celdas: fresh })
  return withProperty(next, "filas", filas)
}

export function removeRow(table: LayoutTable, row: number): LayoutTable {
  const source = rowsOf(table)
  if (source.length <= 1) return table
  const placement = placeCells(source)
  const rows = grid(table)
  const moved: Array<{ col: number; cell: LayoutCell }> = []
  for (const cell of placement.cells) {
    if (cell.row < row && cell.row + cell.rowSpan > row) rows[cell.row]![cell.index] = withSpan(rows[cell.row]![cell.index]!, "filas_combinadas", cell.rowSpan - 1)
    if (cell.row === row && cell.rowSpan > 1) moved.push({ col: cell.col, cell: withSpan(rows[row]![cell.index]!, "filas_combinadas", cell.rowSpan - 1) })
  }
  for (const { col, cell } of moved.reverse()) rows[row + 1]!.splice(firstIndex(placement, row + 1, col), 0, cell)
  rows.splice(row, 1)
  const kept = source.filter((_, index) => index !== row)
  return withProperty(table, "filas", kept.map((item, index) => withProperty(item, "celdas", rows[index] ?? [])))
}

export function canMoveRow(table: LayoutTable, row: number, direction: -1 | 1): boolean {
  const source = rowsOf(table)
  const other = row + direction
  if (other < 0 || other >= source.length) return false
  const placement = placeCells(source)
  return placement.cells.every((cell) => {
    const touches = (target: number): boolean => cell.row <= target && cell.row + cell.rowSpan > target
    return !(touches(row) || touches(other)) || cell.rowSpan === 1
  })
}

export function moveRow(table: LayoutTable, row: number, direction: -1 | 1): LayoutTable {
  if (!canMoveRow(table, row, direction)) return table
  const rows = rowsOf(table)
  const other = row + direction
  ;[rows[row], rows[other]] = [rows[other]!, rows[row]!]
  return withProperty(table, "filas", rows)
}

export function insertColumn(table: LayoutTable, at: number): LayoutTable {
  const placement = placeCells(rowsOf(table))
  const rows = grid(table)
  const covered = new Set<number>()
  for (const cell of placement.cells) {
    if (cell.col < at && cell.col + cell.colSpan > at) {
      let widened = withSpan(rows[cell.row]![cell.index]!, "columnas_combinadas", cell.colSpan + 1)
      const widths = widthsOf(rows[cell.row]![cell.index]!)
      if (widths) widened = withProperty(widened, "anchos", [...widths.slice(0, at - cell.col), widths[at - cell.col - 1]!, ...widths.slice(at - cell.col)])
      rows[cell.row]![cell.index] = widened
      for (let down = 0; down < cell.rowSpan; down += 1) covered.add(cell.row + down)
    }
  }
  const inserts: Array<{ row: number; cell: LayoutCell }> = []
  for (let row = 0; row < rows.length; row += 1) {
    if (covered.has(row)) continue
    const near = placement.at(row, at > 0 ? at - 1 : 0)
    let blank = blankLike(near ? rows[near.row]![near.index] : undefined)
    if (near && near.row === row && near.rowSpan > 1) {
      const down = Array.from({ length: near.rowSpan - 1 }, (_, step) => row + step + 1)
      if (down.every((item) => !covered.has(item))) {
        blank = withSpan(blank, "filas_combinadas", near.rowSpan)
        down.forEach((item) => covered.add(item))
      }
    }
    inserts.push({ row, cell: blank })
  }
  for (const { row, cell } of inserts) rows[row]!.splice(firstIndex(placement, row, at), 0, cell)
  return setCells(table, rows)
}

export function removeColumn(table: LayoutTable, col: number): LayoutTable {
  const placement = placeCells(rowsOf(table))
  if (placement.columns <= 1) return table
  const rows = grid(table)
  const removed: Placed[] = []
  for (const cell of placement.cells) {
    if (cell.col > col || cell.col + cell.colSpan <= col) continue
    if (cell.colSpan === 1) {
      removed.push(cell)
      continue
    }
    let narrowed = withSpan(rows[cell.row]![cell.index]!, "columnas_combinadas", cell.colSpan - 1)
    const widths = widthsOf(rows[cell.row]![cell.index]!)
    if (widths) narrowed = withProperty(narrowed, "anchos", widths.filter((_, index) => index !== col - cell.col))
    rows[cell.row]![cell.index] = narrowed
  }
  for (const cell of removed.sort((left, right) => right.index - left.index)) rows[cell.row]!.splice(cell.index, 1)
  return setCells(table, rows)
}

export function canMoveColumn(table: LayoutTable, col: number, direction: -1 | 1): boolean {
  const placement = placeCells(rowsOf(table))
  const other = col + direction
  if (other < 0 || other >= placement.columns) return false
  const low = Math.min(col, other)
  return placement.cells.every((cell) => {
    const end = cell.col + cell.colSpan - 1
    const touches = cell.col <= low + 1 && end >= low
    return !touches || cell.colSpan === 1 || (cell.col <= low && end >= low + 1)
  })
}

export function moveColumn(table: LayoutTable, col: number, direction: -1 | 1): LayoutTable {
  if (!canMoveColumn(table, col, direction)) return table
  const placement = placeCells(rowsOf(table))
  const low = Math.min(col, col + direction)
  const rows = grid(table)
  for (const cell of placement.cells) {
    if (cell.colSpan === 1 || cell.col > low || cell.col + cell.colSpan - 1 < low + 1) continue
    const widths = widthsOf(rows[cell.row]![cell.index]!)
    if (!widths) continue
    const swapped = [...widths]
    ;[swapped[low - cell.col], swapped[low + 1 - cell.col]] = [widths[low + 1 - cell.col]!, widths[low - cell.col]!]
    rows[cell.row]![cell.index] = withProperty(rows[cell.row]![cell.index]!, "anchos", swapped)
  }
  rows.forEach((cells, row) => {
    const left = placement.cells.find((cell) => cell.row === row && cell.col === low && cell.colSpan === 1)
    const right = placement.cells.find((cell) => cell.row === row && cell.col === low + 1 && cell.colSpan === 1)
    if (left && right) [cells[left.index], cells[right.index]] = [cells[right.index]!, cells[left.index]!]
  })
  return setCells(table, rows)
}

export function setWidths(cell: LayoutCell, widths: Array<number | null>): LayoutCell {
  if (widths.every((width) => width === null)) return withProperty(cell, "anchos", undefined)
  return withProperty(cell, "anchos", widths.map((width) => (width === null || !Number.isFinite(width) ? 100 : Math.max(0, Math.min(1200, Math.round(width))))))
}

const colorOf = (catalog: StyleCatalog, value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined
  if (/^#[0-9a-fA-F]{6}$/.test(value)) return value
  const named = isObject(catalog.colores) ? catalog.colores[value] : undefined
  return typeof named === "string" ? named : undefined
}

const ALIGN: Record<string, CSSProperties["textAlign"]> = { izquierda: "left", centro: "center", derecha: "right", justificado: "justify" }

export function cellLook(cell: LayoutCell, catalog: StyleCatalog): { header: boolean; style: CSSProperties } {
  const named = typeof cell.estilo === "string" && isObject(catalog.estilos) ? catalog.estilos[cell.estilo] : undefined
  const look = { ...(isObject(named) ? named : {}), ...cell }
  const bold = look.negrita_celda ?? look.negrita
  const italic = look.cursiva_celda ?? look.cursiva
  const style: CSSProperties = {
    backgroundColor: colorOf(catalog, look.fondo),
    color: colorOf(catalog, look.color_texto_celda ?? look.color_texto),
    textAlign: typeof look.alineacion === "string" ? ALIGN[look.alineacion] : undefined,
    fontWeight: bold === true ? "bold" : bold === false ? "normal" : undefined,
    fontStyle: italic === true ? "italic" : undefined,
    textDecoration: look.subrayado === true ? "underline" : undefined,
    borderStyle: look.borde === "ninguno" ? "none" : undefined,
    borderWidth: look.borde === "grueso" ? "2px" : undefined,
  }
  return { header: look.es_encabezado === true, style: Object.fromEntries(Object.entries(style).filter(([, value]) => value !== undefined)) as CSSProperties }
}

export const colorNames = (catalog: StyleCatalog): string[] => (isObject(catalog.colores) ? Object.keys(catalog.colores) : [])
export const styleNames = (catalog: StyleCatalog): string[] => (isObject(catalog.estilos) ? Object.keys(catalog.estilos) : [])

export const cellKey = (row: number, index: number): string => `${row}.${index}`

const MESSAGE_PATH = /^(tablas\.[^\s:]+): ([\s\S]*)$/
const NAMED = /«([^»]+)»/g
const CELL_PARAMETERS = ["campo", "opcion", "contador", "suma", "conteo", "variable", "estilo"]

export function placeLayoutErrors(errors: Record<string, string[]>, kind: string, where: string, table: LayoutTable): LayoutErrors {
  const placed: LayoutErrors = { cells: {}, rows: {}, rest: [] }
  const rows = rowsOf(table)
  const tablePrefix = `tablas.${kind}.${where}.filas.`
  const designPath = `tablas.${kind}.diseño`
  for (const [key, messages] of Object.entries(errors)) {
    for (const message of messages) {
      const found = MESSAGE_PATH.exec(message)
      const full = found ? found[1]! : key
      const shown = found ? message : `${key}: ${message}`
      if (full.startsWith(tablePrefix)) {
        const [row, part, index] = full.slice(tablePrefix.length).split(".")
        if (part === "celdas" && index !== undefined && rows[Number(row)]) {
          ;(placed.cells[cellKey(Number(row), Number(index))] ??= []).push(shown)
          continue
        }
        if (row !== undefined && rows[Number(row)]) {
          ;(placed.rows[row] ??= []).push(shown)
          continue
        }
      }
      if (full === designPath || full.startsWith(`${designPath}.`)) {
        const names = [...message.matchAll(NAMED)].map((match) => match[1]!)
        let matched = false
        rows.forEach((row, r) => {
          if (typeof row.repetir_por === "string" && names.includes(row.repetir_por) && /lista/.test(message)) {
            ;(placed.rows[String(r)] ??= []).push(shown)
            matched = true
            return
          }
          cellsOf(row).forEach((cell, index) => {
            if (!CELL_PARAMETERS.some((name) => typeof cell[name] === "string" && names.includes(cell[name] as string))) return
            ;(placed.cells[cellKey(r, index)] ??= []).push(shown)
            matched = true
          })
        })
        if (matched) continue
      }
      placed.rest.push(shown)
    }
  }
  return placed
}

type FixedAlign = NonNullable<FixedCell["align"]>
const FIXED_ALIGN: Record<FixedAlign, string> = { left: "izquierda", center: "centro", right: "derecha", justify: "justificado" }
const FIXED_KEYS: Array<[keyof FixedCell, string]> = [
  ["header", "es_encabezado"],
  ["colspan", "columnas_combinadas"],
  ["rowspan", "filas_combinadas"],
  ["width", "anchos"],
  ["background", "fondo"],
  ["color", "color_texto_celda"],
  ["align", "alineacion"],
  ["bold", "negrita_celda"],
  ["size", "tamaño_texto"],
]

export function questionScope(questions: FixedQuestion[]): Scope {
  return { fields: fieldsOf(Object.fromEntries(questions.map((question) => [question.key, { title: question.title, type: question.type, ...(question.type === "choice" ? { options: question.options ?? [] } : {}) }]))), resolved: true }
}

const answerOf = (question: string, option: string | undefined): LayoutCell => ({ campo: question, ...(option ? { opcion: option } : {}) })

const layoutPiece = (piece: FixedPart): LayoutCell => {
  if (typeof piece.variable === "string") return { variable: piece.variable }
  if (typeof piece.question === "string") return answerOf(piece.question, piece.option)
  return { texto: piece.text ?? "" }
}

const fixedPiece = (piece: LayoutCell): FixedPart => {
  if (typeof piece.variable === "string") return { variable: piece.variable }
  if (typeof piece.campo === "string") return { question: piece.campo, ...(typeof piece.opcion === "string" && piece.opcion ? { option: piece.opcion } : {}) }
  return { text: text(piece.texto) }
}

export function fixedLayoutTable(rows: Array<{ cells: FixedCell[] }>): LayoutTable {
  const cell = (fixed: FixedCell): LayoutCell => {
    const layout: LayoutCell = fixed.parts ? { contenido: fixed.parts.map(layoutPiece) } : layoutPiece(fixed)
    for (const [name, key] of FIXED_KEYS) {
      const value = fixed[name]
      if (value === undefined || value === null || (name === "header" && value !== true)) continue
      layout[key] = name === "align" ? FIXED_ALIGN[value as FixedAlign] : value
    }
    return layout
  }
  return { filas: rows.map((row) => ({ celdas: row.cells.map(cell) })) }
}

export function fixedTableRows(table: LayoutTable): Array<{ cells: FixedCell[] }> {
  const aligned = Object.fromEntries(Object.entries(FIXED_ALIGN).map(([name, value]) => [value, name])) as Record<string, FixedAlign>
  const cell = (layout: LayoutCell): FixedCell => {
    const fixed: Record<string, unknown> = Array.isArray(layout.contenido) ? { parts: objects(layout.contenido).map(fixedPiece) } : { ...fixedPiece(layout) }
    for (const [name, key] of FIXED_KEYS) {
      const value = layout[key]
      if (value === undefined || value === null || (name === "header" && value !== true)) continue
      if (name === "align") {
        if (typeof value === "string" && aligned[value]) fixed.align = aligned[value]
        continue
      }
      fixed[name] = value
    }
    return fixed as FixedCell
  }
  return rowsOf(table).map((row) => ({ cells: cellsOf(row).map(cell) }))
}

export function fixedQuestionKeys(tables: Array<{ rows: Array<{ cells: FixedCell[] }> }>): Set<string> {
  const keys = new Set<string>()
  for (const table of tables) {
    for (const row of table.rows) {
      for (const cell of row.cells) {
        for (const piece of cell.parts ?? [cell]) if (typeof piece.question === "string") keys.add(piece.question)
      }
    }
  }
  return keys
}

export function dropUnusedQuestions(questions: FixedQuestion[], before: Array<{ rows: Array<{ cells: FixedCell[] }> }>, after: Array<{ rows: Array<{ cells: FixedCell[] }> }>): FixedQuestion[] {
  const used = fixedQuestionKeys(after)
  const gone = new Set([...fixedQuestionKeys(before)].filter((key) => !used.has(key)))
  if (!questions.some((question) => gone.has(question.key))) return questions
  return questions.filter((question) => !gone.has(question.key)).map((question) => (question.show_if && gone.has(question.show_if.question) ? { ...question, show_if: null } : question))
}
