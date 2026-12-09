"use client"

import { createElement, type KeyboardEvent, type ReactNode } from "react"
import { cn } from "@/lib/utils"
import {
  cellKey,
  cellKind,
  cellLook,
  cellsOf,
  fieldAt,
  placeCells,
  rowsOf,
  scopeIn,
  tableWidths,
  type Choice,
  type LayoutCell,
  type LayoutTable,
  type Scope,
  type StyleCatalog,
} from "@/lib/templateLayout"
import { isObject } from "@/lib/templateCode"
import "@/components/domain/syllabus/FreeTextContent.css"

export type CellSelection = { row: number; index: number }

type TemplateLayoutGridProps = {
  table: LayoutTable
  scope: Scope
  catalog: StyleCatalog
  variables: Choice[]
  selected: CellSelection | null
  invalid: Record<string, string[]>
  invalidRows: Record<string, string[]>
  onSelect: (selection: CellSelection) => void
  onEdit: () => void
  /** Draw it like the app's own tables (not like the document page): no row labels, no document colours or widths. */
  web?: boolean
}

const MOVES: Record<string, [number, number]> = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }

const named = (choices: Choice[], value: unknown): string => choices.find((item) => item.value === value)?.label ?? String(value ?? "")

function Data({ children }: { children: ReactNode }) {
  return <span className="document-variable">{children}</span>
}

export function cellPreview(cell: LayoutCell, scope: Scope, variables: Choice[]): ReactNode {
  const title = (path: unknown): string => (typeof path === "string" ? (fieldAt(scope, path)?.title ?? path) : "")
  switch (cellKind(cell)) {
    case "texto":
      return typeof cell.texto === "string" ? cell.texto : ""
    case "campo":
      return <Data>{title(cell.campo)}</Data>
    case "opcion": {
      const field = typeof cell.campo === "string" ? fieldAt(scope, cell.campo) : null
      const label = field?.options.find(([key]) => key === cell.opcion)?.[1] ?? String(cell.opcion)
      return <Data>{`${typeof cell.marca === "string" && cell.marca ? cell.marca : "X"} si ${label}`}</Data>
    }
    case "contador":
      return <Data>{`N.º (${String(cell.contador)})`}</Data>
    case "numeracion":
      return <Data>N.º de fila</Data>
    case "suma": {
      const [list = "", field = ""] = String(cell.suma).split(".*.")
      return <Data>{`Suma de ${fieldAt(scopeIn(scope, list), field)?.title ?? String(cell.suma)}`}</Data>
    }
    case "conteo":
      return <Data>{`Cantidad de ${title(cell.conteo)}`}</Data>
    case "variable":
      return <Data>{named(variables, cell.variable)}</Data>
    case "contenido":
      return (Array.isArray(cell.contenido) ? cell.contenido : []).map((piece, index) => {
        if (!isObject(piece)) return null
        if (typeof piece.texto === "string") return <span key={index}>{piece.texto}</span>
        if (typeof piece.variable === "string") return <Data key={index}>{named(variables, piece.variable)}</Data>
        if (typeof piece.campo === "string") return <Data key={index}>{title(piece.campo)}</Data>
        return <span key={index}> </span>
      })
    case "otro":
      return <Data>Otro contenido</Data>
    default:
      return ""
  }
}

export function TemplateLayoutGrid({ table, scope, catalog, variables, selected, invalid, invalidRows, onSelect, onEdit, web = false }: TemplateLayoutGridProps) {
  const rows = rowsOf(table)
  const placement = placeCells(rows)
  const widths = tableWidths(rows)
  const total = widths?.reduce((sum, width) => sum + width, 0) ?? 0
  const columns = placement.cells.reduce((most, cell) => Math.max(most, cell.col + cell.colSpan), 0)
  const active = selected && placement.cells.some((cell) => cell.row === selected.row && cell.index === selected.index) ? selected : { row: 0, index: 0 }

  const keyDown = (event: KeyboardEvent<HTMLTableCellElement>, row: number, index: number): void => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return
    if (event.key === "Enter" || event.key === "F2") {
      event.preventDefault()
      onEdit()
      return
    }
    const move = MOVES[event.key]
    const own = placement.cells.find((cell) => cell.row === row && cell.index === index)
    if (!move || !own) return
    const [down, across] = move
    const target = placement.at(down > 0 ? own.row + own.rowSpan : down < 0 ? own.row - 1 : own.row, across > 0 ? own.col + own.colSpan : across < 0 ? own.col - 1 : own.col)
    if (!target) return
    event.preventDefault()
    onSelect({ row: target.row, index: target.index })
    const element = event.currentTarget.closest("table")?.querySelector<HTMLElement>(`[data-cell="${cellKey(target.row, target.index)}"]`)
    element?.focus()
    element?.scrollIntoView?.({ block: "nearest", inline: "nearest" })
  }

  if (web)
    return (
      <div className="w-full overflow-x-auto rounded-md bg-card shadow-surface ring-1 ring-surface-ring" data-web-grid>
        <table role="grid" aria-label="Diseño de la tabla" className="w-full border-collapse text-sm">
          <tbody>
            {rows.map((row, r) => (
              <tr key={r} role="row" data-row={r} className="border-b last:border-b-0">
                {cellsOf(row).map((cell, index) => {
                  const key = cellKey(r, index)
                  const header = cellLook(cell, catalog).header
                  const placed = placement.cells.find((item) => item.row === r && item.index === index)
                  const isSelected = selected?.row === r && selected.index === index
                  const isActive = active.row === r && active.index === index
                  const errors = invalid[key] ?? []
                  const preview = cellPreview(cell, scope, variables)
                  return createElement(
                    header ? "th" : "td",
                    {
                      key,
                      role: "gridcell",
                      "data-cell": key,
                      "data-kind": cellKind(cell),
                      tabIndex: isActive ? 0 : -1,
                      "aria-selected": isSelected,
                      "aria-invalid": errors.length ? true : undefined,
                      colSpan: placed && placed.colSpan > 1 ? placed.colSpan : undefined,
                      rowSpan: placed && placed.rowSpan > 1 ? placed.rowSpan : undefined,
                      className: cn(
                        "cursor-pointer border-r px-3 py-2 text-left align-top whitespace-pre-line outline-none transition-interactive last:border-r-0 hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
                        header ? "bg-muted/60 font-medium text-foreground" : "font-normal",
                        isSelected && "bg-accent shadow-[inset_0_0_0_2px_var(--ring)]",
                        errors.length && "shadow-[inset_0_0_0_2px_var(--destructive)]",
                      ),
                      onClick: () => onSelect({ row: r, index }),
                      onFocus: () => {
                        if (!isSelected) onSelect({ row: r, index })
                      },
                      onKeyDown: (event: KeyboardEvent<HTMLTableCellElement>) => keyDown(event, r, index),
                    },
                    preview === "" ? <span className="text-muted-foreground">Vacía</span> : preview,
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )

  return (
    <div className="free-text-content -m-1 overflow-x-auto p-1">
      <table role="grid" aria-label="Diseño de la tabla" className="free-text-table text-base" style={{ tableLayout: widths ? "fixed" : undefined, minWidth: `${9 + columns * 6}rem` }}>
        {widths ? (
          <colgroup>
            <col style={{ width: "9rem" }} />
            {widths.map((width, index) => <col key={index} style={{ width: `${(width / total) * 100}%` }} />)}
          </colgroup>
        ) : null}
        <tbody>
          {rows.map((row, r) => {
            const rowScope = typeof row.repetir_por === "string" ? scopeIn(scope, row.repetir_por) : scope
            const repeated = typeof row.repetir_por === "string"
            const rowInvalid = Boolean(invalidRows[String(r)]?.length)
            return (
              <tr key={r} role="row" data-row={r} data-invalid={rowInvalid || undefined}>
                <td role="rowheader" className={cn("align-middle text-sm text-muted-foreground", rowInvalid && "text-destructive-text")} style={{ border: "none", background: "transparent" }}>
                  <span className="block whitespace-nowrap">{`Fila ${r + 1}`}</span>
                  {repeated ? <span className="block font-medium text-foreground">{`Se repite por «${String(row.repetir_por)}»`}</span> : null}
                </td>
                {cellsOf(row).map((cell, index) => {
                  const key = cellKey(r, index)
                  const look = cellLook(cell, catalog)
                  const placed = placement.cells.find((item) => item.row === r && item.index === index)
                  const isSelected = selected?.row === r && selected.index === index
                  const isActive = active.row === r && active.index === index
                  const errors = invalid[key] ?? []
                  return createElement(
                    look.header ? "th" : "td",
                    {
                      key,
                      role: "gridcell",
                      "data-cell": key,
                      "data-kind": cellKind(cell),
                      tabIndex: isActive ? 0 : -1,
                      "aria-selected": isSelected,
                      "aria-invalid": errors.length ? true : undefined,
                      colSpan: placed && placed.colSpan > 1 ? placed.colSpan : undefined,
                      rowSpan: placed && placed.rowSpan > 1 ? placed.rowSpan : undefined,
                      style: look.style,
                      className: cn(
                        "cursor-pointer whitespace-pre-line align-top outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset",
                        isSelected && "shadow-[inset_0_0_0_2px_var(--ring)]",
                        errors.length && "shadow-[inset_0_0_0_2px_var(--destructive)]",
                      ),
                      onClick: () => onSelect({ row: r, index }),
                      onFocus: () => {
                        if (!isSelected) onSelect({ row: r, index })
                      },
                      onKeyDown: (event: KeyboardEvent<HTMLTableCellElement>) => keyDown(event, r, index),
                    },
                    cellPreview(cell, rowScope, variables),
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
