import type { TemplateSectionPayload } from "@/api/template"

export type DragItem = { kind: "field" | "section"; id: string }
export type DropMark = { kind: "field"; sectionId: string; index: number } | { kind: "section"; index: number }

type DropPoint = { target: EventTarget | null; clientY: number }

const inLowerHalf = (clientY: number, element: Element): boolean => {
  const rect = element.getBoundingClientRect()
  return clientY > rect.top + rect.height / 2
}

export const sameMark = (first: DropMark | null, second: DropMark | null): boolean => JSON.stringify(first) === JSON.stringify(second)

export const dropMarkFor = (point: DropPoint, dragging: DragItem | null, sections: TemplateSectionPayload[], open: (sectionId: string) => boolean, current: DropMark | null): DropMark | null => {
  const target = point.target instanceof Element ? point.target : null
  const element = target?.closest("[data-form-section]")
  const sectionIndex = element ? sections.findIndex((section) => section.id === element.getAttribute("data-form-section")) : -1
  const section = sections[sectionIndex]
  if (!dragging || !element || !section) return null
  if (dragging.kind === "section") return { kind: "section", index: sectionIndex + (inLowerHalf(point.clientY, element) ? 1 : 0) }
  const row = target?.closest("[data-field-card]")
  const index = row ? section.fields.findIndex((field) => field.id === row.getAttribute("data-field-card")) : -1
  if (row && index >= 0) return { kind: "field", sectionId: section.id, index: index + (inLowerHalf(point.clientY, row) ? 1 : 0) }
  if (target?.closest("[data-section-card]")) return { kind: "field", sectionId: section.id, index: open(section.id) ? 0 : section.fields.length }
  if (current?.kind === "field" && current.sectionId === section.id) return current
  return { kind: "field", sectionId: section.id, index: section.fields.length }
}
