"use client"

import type { Editor } from "@tiptap/core"
import { isInTable, selectedRect } from "@tiptap/pm/tables"
import { useEffect, useRef, useState } from "react"
import { gridTable } from "@/components/domain/configuration/templateGrid"
import { cn } from "@/lib/utils"
import { placedCells } from "@silabos/shared/lib/responseTable"
import { columnLetter } from "@silabos/shared/lib/tableFormula"

type Edges = { columns: number[]; rows: number[] }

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

const measured = (editor: Editor, base: HTMLElement): Edges => {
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
  return { columns: spread(columns, Math.max(0, ...columns.keys())), rows: spread(rows, Math.max(0, ...rows.keys())) }
}

const sameEdges = (left: Edges, right: Edges): boolean => JSON.stringify(left) === JSON.stringify(right)

function Ruler({ axis, edges, label, marked }: { axis: "column" | "row"; edges: number[]; label: (index: number) => string; marked: [number, number] }) {
  return edges.slice(0, -1).map((edge, index) => {
    const size = edges[index + 1]! - edge
    return (
      <span key={index} data-grid-ruler={axis} className={cn("template-grid__ruler", index >= marked[0] && index < marked[1] && "template-grid__ruler--marked")} style={axis === "column" ? { top: 0, left: edge, width: size } : { left: 0, top: edge, height: size }}>
        {label(index)}
      </span>
    )
  })
}

export function TemplateGridRulers({ editor, marked }: { editor: Editor; marked: boolean }) {
  const base = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState<Edges>({ columns: [], rows: [] })

  useEffect(() => {
    const measure = (): void => {
      if (!base.current || editor.isDestroyed) return
      const next = measured(editor, base.current)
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
  }, [editor])

  const rect = marked && isInTable(editor.state) ? selectedRect(editor.state) : { left: 0, right: 0, top: 0, bottom: 0 }

  return (
    <div ref={base} className="template-grid__rulers" aria-hidden="true">
      <Ruler axis="column" edges={edges.columns} label={columnLetter} marked={[rect.left, rect.right]} />
      <Ruler axis="row" edges={edges.rows} label={(row) => String(row + 1)} marked={[rect.top, rect.bottom]} />
    </div>
  )
}
