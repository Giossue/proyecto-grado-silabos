"use client"

import { Columns3 } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

export const MAX_HIDEABLE_COLUMNS = 24
const LEVELS = 5
const NONE: ReadonlySet<number> = new Set()

type Column = { label: string; position: number }

const tablesNear = (start: HTMLElement | null): HTMLTableElement[] => {
  let node = start?.parentElement ?? null
  for (let level = 0; level < LEVELS && node !== null; level++, node = node.parentElement) {
    const found = Array.from(node.querySelectorAll("table"))
    if (found.length > 0) return found
  }
  return []
}

const headsOf = (table: HTMLTableElement | null): Element[] => Array.from(table?.querySelectorAll("thead tr:last-child > th") ?? [])

const selectionOffset = (table: HTMLTableElement): number => (headsOf(table)[0]?.hasAttribute("data-selection-column") ? 1 : 0)

const labelsOf = (table: HTMLTableElement | null): string[] =>
  headsOf(table).filter((cell) => !cell.hasAttribute("data-selection-column")).map((cell) => cell.getAttribute("aria-label")?.trim() || cell.textContent?.trim() || "")

const columnsOf = (labels: string[]): Column[] => labels.map((label, index) => ({ label, position: index + 1 })).filter(({ label, position }) => label !== "" && position <= MAX_HIDEABLE_COLUMNS)

/** Siempre queda una columna a la vista: si la tabla cambia y solo quedan columnas ocultas, se muestran todas. */
const hiddenIn = (labels: string[], hidden: ReadonlySet<number>): ReadonlySet<number> => (columnsOf(labels).every(({ position }) => hidden.has(position)) ? NONE : hidden)

/** La primera tabla y las que repiten sus encabezados: una lista partida en grupos es una sola para «Columnas». */
const alike = (tables: HTMLTableElement[]): HTMLTableElement[] => {
  const heads = labelsOf(tables[0] ?? null).join("|")
  return tables.filter((table) => labelsOf(table).join("|") === heads)
}

const showColumns = (table: HTMLTableElement, hidden: ReadonlySet<number>): void => {
  const offset = selectionOffset(table)
  for (const row of Array.from(table.rows)) {
    Array.from(row.cells).forEach((cell, index) => {
      const display = cell.colSpan === 1 && hidden.has(index + 1 - offset) ? "none" : ""
      if (cell.style.display !== display) cell.style.display = display
    })
  }
}

export function ColumnsMenu({ className }: { className?: string }) {
  const anchor = useRef<HTMLSpanElement>(null)
  const [labels, setLabels] = useState<string[]>([])
  const [chosen, setChosen] = useState<ReadonlySet<number>>(NONE)
  const chosenRef = useRef(chosen)

  const apply = useCallback((): void => {
    const tables = alike(tablesNear(anchor.current))
    const next = labelsOf(tables[0] ?? null)
    setLabels((current) => (current.length === next.length && current.every((label, index) => label === next[index]) ? current : next))
    for (const table of tables) showColumns(table, hiddenIn(next, chosenRef.current))
  }, [])

  useEffect(() => {
    chosenRef.current = chosen
    apply()
  }, [chosen, apply])

  useEffect(() => {
    const holder = anchor.current
    const root = holder?.closest("main") ?? document.body
    const watcher = new MutationObserver(apply)
    watcher.observe(root, { childList: true, subtree: true })
    return () => {
      watcher.disconnect()
      for (const table of alike(tablesNear(holder))) showColumns(table, NONE)
    }
  }, [apply])

  const toggle = (position: number, shown: boolean): void => {
    setChosen((current) => {
      const next = new Set(hiddenIn(labels, current))
      if (shown) next.delete(position)
      else next.add(position)
      return next
    })
  }

  const columns = columnsOf(labels)
  const hidden = hiddenIn(labels, chosen)
  const visible = columns.filter(({ position }) => !hidden.has(position)).length
  return (
    <span ref={anchor} className={cn("hidden sm:contents", columns.length === 0 && "sm:hidden")} data-columns-menu>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" className={className}>
            <Columns3 data-icon="inline-start" aria-hidden="true" />
            Columnas ({visible})
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-52">
          <DropdownMenuGroup>
            {columns.map(({ label, position }) => (
              <DropdownMenuCheckboxItem key={`${position}-${label}`} checked={!hidden.has(position)} disabled={visible === 1 && !hidden.has(position)} onSelect={(event) => event.preventDefault()} onCheckedChange={(shown) => toggle(position, shown)}>
                {label}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuGroup>
          {hidden.size > 0 ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={(event) => { event.preventDefault(); setChosen(NONE) }}>
                Mostrar todas
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  )
}
