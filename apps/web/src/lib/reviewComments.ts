import type { CorrectionComment } from "@silabos/shared/lib/correctionComments"

export type CommentOrigin = "docente" | "plantilla" | "coordinacion" | "malla"

export const ORIGIN_NOTICES: Record<Exclude<CommentOrigin, "docente">, string> = {
  plantilla: "Esto lo pone la plantilla de Administración",
  malla: "Esto viene de la malla: corríjalo en Malla",
  coordinacion: "Esto lo pone Coordinación en el proyecto de carrera",
}

export type CommentAnchor = {
  section_key: string
  field_key: string
  label: string
  part: string | null
  quote: string | null
  origin: CommentOrigin
  element: HTMLElement
}

const elementOf = (node: Node | null): Element | null => (node === null ? null : node instanceof Element ? node : node.parentElement)

const entryNumber = (item: Element, field: Element): number => {
  const depth = (element: Element): number => {
    let count = 0
    for (let parent = element.parentElement?.closest("li"); parent && field.contains(parent); parent = parent.parentElement?.closest("li")) count++
    return count
  }
  const level = depth(item)
  const outer = item.parentElement?.closest("li") ?? null
  const siblings = [...field.querySelectorAll<Element>("li")].filter((candidate) => depth(candidate) === level && (candidate.parentElement?.closest("li") ?? null) === outer)
  return siblings.indexOf(item) + 1
}

const headerRow = (row: Element): boolean => row.children.length > 0 && [...row.children].every((cell) => cell.tagName === "TH")

export function partOf(node: Node | null, field: Element): string | null {
  const start = elementOf(node)
  if (start === null || !field.contains(start)) return null
  const cell = start.closest("td, th")
  const row = cell?.closest("tr")
  if (cell && row && field.contains(row)) {
    if (headerRow(row)) return null
    const rows = [...(row.parentElement?.children ?? [])]
    const number = rows.filter((candidate) => !headerRow(candidate)).indexOf(row) + 1
    const columns = [...row.children]
    const column = columns.indexOf(cell)
    const header = rows.find(headerRow)?.children[column]?.textContent?.trim()
    return header && columns.length > 1 ? `Fila ${number} › ${header}` : `Fila ${number}`
  }
  const item = start.closest("li")
  if (item && item !== field && field.contains(item)) return `Punto ${entryNumber(item, field)}`
  return null
}

const touchesMalla = (range: Range | null, start: Element): boolean => {
  if (start.closest('[data-origin="malla"]')) return true
  if (range === null || range.collapsed) return false
  const root = elementOf(range.commonAncestorContainer)
  return [...(root?.querySelectorAll('[data-origin="malla"]') ?? [])].some((mark) => range.intersectsNode(mark))
}

export function anchorAt(target: Node | null, selection: Selection | null): CommentAnchor | null {
  const range = selection !== null && selection.rangeCount > 0 && !selection.isCollapsed ? selection.getRangeAt(0) : null
  const start = elementOf(range?.startContainer ?? target)
  const field = start?.closest<HTMLElement>("[data-field-key]") ?? null
  if (start === null || field === null) return null
  if (range !== null && elementOf(range.endContainer)?.closest("[data-field-key]") !== field) return null
  const section = field.closest<HTMLElement>("[data-section]")
  const own = (field.dataset.origin ?? "plantilla") as CommentOrigin
  const quote = range?.toString().replace(/\s+/g, " ").trim() || null
  return {
    section_key: section?.dataset.section ?? "",
    field_key: field.dataset.fieldKey ?? "",
    label: field.dataset.fieldLabel ?? "",
    part: partOf(range?.startContainer ?? target, field),
    quote,
    origin: own === "docente" && touchesMalla(range, start) ? "malla" : own,
    element: field,
  }
}

export type TeacherComment = CorrectionComment & { index: number; changed: boolean }
