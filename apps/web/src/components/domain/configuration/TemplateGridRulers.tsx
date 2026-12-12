"use client"

import type { Editor } from "@tiptap/core"
import { useEffect, useState, type RefObject } from "react"
import { gridTable } from "@/components/domain/configuration/templateGrid"
import { cn } from "@/lib/utils"
import { placedCells } from "@silabos/shared/lib/responseTable"
import { columnLetter } from "@silabos/shared/lib/tableFormula"

export type GridEdges = { columns: number[]; rows: number[] }
export type ChosenRect = { left: number; right: number; top: number; bottom: number }

const spread = (known: Map<number, number>, count: number): number[] => {
  const edges = Array.from({ length: count + 1 }, (_, index) => known.get(index))
  return edges.map((edge, index) => {
    if (edge !== undefined) return edge
    const before = edges.findLastIndex((other, position) => position < index && other !== undefined)
    const after = edges.findIndex((other, position) => position > index && other !== undefined)
    const [from, to] = [edges[before] ?? 0, edges[after] ?? 0]
    return from + ((to - from) * (index - before)) / (after - before)
  })
}

const measured = (editor: Editor, base: HTMLElement): GridEdges => {
  const origin = base.getBoundingClientRect()
  const table = editor.view.dom.querySelector("table")
  const boxes = [...(table?.querySelectorAll("td, th") ?? [])].map((cell) => cell.getBoundingClientRect())
  const [columns, rows] = [new Map<number, number>(), new Map<number, number>()]
  const placed = placedCells(gridTable(editor))
  placed.forEach(({ row, column, rowspan, colspan }, index) => {
    const box = boxes[index]
    if (!box) return
    columns.set(column, box.left - origin.left).set(column + colspan, box.right - origin.left)
    rows.set(row, box.top - origin.top).set(row + rowspan, box.bottom - origin.top)
  })
  const outer = table?.getBoundingClientRect()
  if (outer && columns.size > 0) {
    columns.set(0, outer.left - origin.left).set(Math.max(...columns.keys()), outer.right - origin.left)
    rows.set(0, outer.top - origin.top).set(Math.max(...rows.keys()), outer.bottom - origin.top)
  }
  return { columns: spread(columns, Math.max(0, ...columns.keys())), rows: spread(rows, Math.max(0, ...rows.keys())) }
}

const sameEdges = (left: GridEdges, right: GridEdges): boolean => JSON.stringify(left) === JSON.stringify(right)

export type RulerAxis = "column" | "row"

function Ruler({ axis, edges, label, marked, onChoose }: { axis: RulerAxis; edges: number[]; label: (index: number) => string; marked: [number, number]; onChoose?: (axis: RulerAxis, index: number) => void }) {
  return edges.slice(0, -1).map((edge, index) => {
    const size = edges[index + 1]! - edge
    return (
      <span
        key={index}
        data-grid-ruler={axis}
        className={cn("template-grid__ruler", index >= marked[0] && index < marked[1] && "template-grid__ruler--marked", onChoose && "template-grid__ruler--choosable")}
        style={axis === "column" ? { top: 0, left: edge, width: size } : { left: 0, top: edge, height: size }}
        onMouseDown={
          onChoose
            ? (event) => {
                event.preventDefault()
                onChoose(axis, index)
              }
            : undefined
        }
      >
        {label(index)}
      </span>
    )
  })
}

export function useGridEdges(editor: Editor | null, sheet: RefObject<HTMLElement | null>): GridEdges {
  const [edges, setEdges] = useState<GridEdges>({ columns: [], rows: [] })

  useEffect(() => {
    if (!editor) return
    const measure = (): void => {
      if (!sheet.current || editor.isDestroyed) return
      const next = measured(editor, sheet.current)
      setEdges((current) => (sameEdges(current, next) ? current : next))
    }
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure)
    observer?.observe(editor.view.dom)
    editor.on("transaction", measure)
    measure()
    return () => {
      observer?.disconnect()
      editor.off("transaction", measure)
    }
  }, [editor, sheet])

  return edges
}

export function TemplateGridRulers({ edges, chosen, onChoose }: { edges: GridEdges; chosen: ChosenRect | null; onChoose?: (axis: RulerAxis, index: number) => void }) {
  const { left, right, top, bottom } = chosen ?? { left: 0, right: 0, top: 0, bottom: 0 }

  return (
    <div className="template-grid__rulers" aria-hidden="true">
      <Ruler axis="column" edges={edges.columns} label={columnLetter} marked={[left, right]} onChoose={onChoose} />
      <Ruler axis="row" edges={edges.rows} label={(row) => String(row + 1)} marked={[top, bottom]} onChoose={onChoose} />
    </div>
  )
}
