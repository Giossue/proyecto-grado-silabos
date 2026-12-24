"use client"

import * as React from "react"
import { cn } from "cn"
import { InboxIcon } from "lucide-react"

import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { withoutFinalPeriodText } from "@/components/ui/plain-text"
import { useHorizontalOverflow } from "@/components/ui/use-horizontal-overflow"

type TableSection = "header" | "body" | "footer"

const TableSectionContext = React.createContext<TableSection>("header")

const TableListContext = React.createContext(true)

function Table({
  className,
  label,
  cards = true,
  ...props
}: React.ComponentProps<"table"> & { label?: string; cards?: boolean }) {
  const [container, setContainer] = React.useState<HTMLDivElement | null>(null)
  const { canScrollLeft, canScrollRight, overflows } =
    useHorizontalOverflow(container)
  const pinned = cards && !overflows
  const pinsWhileScrolling = cards && overflows

  React.useEffect(() => {
    if (container === null || !pinsWhileScrolling) return
    const measure = () => container.style.setProperty("--table-height", `${container.offsetHeight}px`)
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    measure()
    return () => observer.disconnect()
  }, [container, pinsWhileScrolling])

  return (
    <div className="relative w-full min-w-0" data-table-pin={pinsWhileScrolling ? "" : undefined}>
      <div
        ref={setContainer}
        data-slot="table-container"
        className={cn(
          "w-full rounded-md bg-card shadow-surface ring-1 ring-surface-ring [&:has(>table[data-cards=true])]:max-sm:shadow-none [&:has(>table[data-cards=true])]:max-sm:ring-0 [&:has(>table[data-cards=true])]:max-sm:overflow-visible [&:has(>table[data-cards=true])]:max-sm:bg-transparent",
          pinned
            ? "overflow-clip sm:[&>table>thead]:sticky sm:[&>table>thead]:top-0 sm:[&>table>thead]:z-10 sm:[&>table>thead>tr]:border-b-0 sm:[&>table>thead>tr>th]:relative sm:[&>table>thead>tr>th]:bg-muted sm:[&>table>thead>tr>th]:after:absolute sm:[&>table>thead>tr>th]:after:inset-x-0 sm:[&>table>thead>tr>th]:after:bottom-0 sm:[&>table>thead>tr>th]:after:h-px sm:[&>table>thead>tr>th]:after:bg-border"
            : "overflow-x-auto overflow-y-hidden"
        )}
        tabIndex={overflows ? 0 : undefined}
        role={overflows ? "region" : undefined}
        aria-label={
          overflows ? (label ?? "Tabla con desplazamiento horizontal") : undefined
        }
      >
        <TableListContext.Provider value={cards}>
          <table
            data-slot="table"
            role="table"
            aria-label={label}
            data-overflows={overflows ? "true" : "false"}
            data-cards={cards ? "true" : "false"}
            className={cn("w-full caption-bottom text-base", className)}
            {...props}
          />
        </TableListContext.Provider>
      </div>
      <div
        data-table-edge="left"
        className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-card to-transparent"
        style={canScrollLeft ? undefined : { display: "none" }}
        aria-hidden="true"
      />
      <div
        data-table-edge="right"
        className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-card to-transparent"
        style={canScrollRight ? undefined : { display: "none" }}
        aria-hidden="true"
      />
    </div>
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  const list = React.useContext(TableListContext)

  return (
    <thead
      data-slot="table-header"
      role="rowgroup"
      className={cn(list ? "bg-muted" : "bg-card", "[&_tr]:border-b", className)}
      {...props}
    />
  )
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <TableSectionContext.Provider value="body">
      <tbody
        data-slot="table-body"
        role="rowgroup"
        className={cn("[&_tr:last-child]:border-0", className)}
        {...props}
      />
    </TableSectionContext.Provider>
  )
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "bg-muted/50 border-t font-medium [&>tr]:last:border-b-0",
        className
      )}
      {...props}
    />
  )
}

const annotateCardRow = (node: HTMLTableRowElement): void => {
  const table = node.closest("table")
  if (table?.dataset.cards !== "true") return
  const names = Array.from(
    table.querySelectorAll(":scope > thead > tr:last-child > th")
  ).map((head) => head.textContent?.trim() ?? "")
  const cells = Array.from(node.children).filter(
    (cell): cell is HTMLTableCellElement => cell instanceof HTMLTableCellElement
  )
  node.dataset.cardEmpty = String(cells.length === 1 && cells[0].colSpan > 1)
  let titled = false
  let selectable = false
  let column = 0
  for (const cell of cells) {
    const name = names[column] ?? ""
    const text = cell.textContent?.trim() ?? ""
    const isActions = cell.querySelector("[data-table-actions]") !== null
    const isSelect: boolean =
      !isActions &&
      !selectable &&
      name === "" &&
      cell.querySelector('[role="checkbox"], input[type="checkbox"]') !== null
    let role = "data"
    if (isActions) role = "actions"
    else if (isSelect) role = "select"
    else if (
      !titled &&
      text !== "" &&
      !["Fila", "#"].includes(name) &&
      cell.colSpan === 1
    ) {
      role = "title"
      titled = true
    }
    cell.dataset.label =
      role === "data" && cell.dataset.cardNoLabel !== "true" ? name : ""
    cell.dataset.cardRole = role
    selectable ||= isSelect
    const shown = [...cell.querySelectorAll('[data-card-line], [data-slot="badge"]')].reduce((rest, line) => rest.replace(line.textContent ?? "", ""), cell.textContent ?? "").trim()
    const wide =
      shown.length > 22 ||
      cell.querySelector('input, select, textarea, [role="combobox"], table') !==
        null ||
      cell.dataset.cardSpan === "full"
    cell.dataset.cardWide = String((role === "data" || role === "title") && wide)
    column += cell.colSpan
  }
}

function TableRow({
  className,
  ref,
  ...props
}: React.ComponentProps<"tr">) {
  const section = React.useContext(TableSectionContext)
  const list = React.useContext(TableListContext)
  const row = React.useRef<HTMLTableRowElement | null>(null)
  const composedRef = React.useCallback(
    (node: HTMLTableRowElement | null) => {
      row.current = node
      if (typeof ref === "function") ref(node)
      else if (ref) ref.current = node
    },
    [ref]
  )

  React.useLayoutEffect(() => {
    if (row.current && section === "body") annotateCardRow(row.current)
  })

  return (
    <tr
      ref={composedRef}
      data-slot="table-row"
      role="row"
      className={cn(
        "border-b transition-interactive",
        section === "body"
          ? cn("hover:bg-muted/50 has-aria-expanded:bg-muted/50 data-[state=selected]:bg-muted", list && "sm:even:bg-muted sm:even:hover:bg-muted-foreground/10")
          : "data-[state=selected]:bg-muted",
        className
      )}
      {...props}
    />
  )
}

function TableHead({ className, scope, ...props }: React.ComponentProps<"th">) {
  const list = React.useContext(TableListContext)

  return (
    <th
      data-slot="table-head"
      role={scope === "row" ? "rowheader" : "columnheader"}
      scope={scope}
      className={cn(
        "text-foreground h-10 text-left align-middle font-medium whitespace-nowrap [&:has([role=checkbox])]:pr-0 *:[[role=checkbox]]:translate-y-0.5",
        list ? "px-5 py-0" : "px-2",
        className
      )}
      {...props}
    />
  )
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  const list = React.useContext(TableListContext)

  return (
    <td
      data-slot="table-cell"
      role="cell"
      className={cn(
        "align-middle whitespace-normal break-words [&:has([role=checkbox])]:pr-0 *:[[role=checkbox]]:translate-y-0.5",
        list ? "px-5 py-4" : "p-2",
        className
      )}
      {...props}
    />
  )
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("text-muted-foreground mt-4 text-base", className)}
      {...props}
    />
  )
}

function TableEmpty({
  className,
  colSpan = 1,
  children,
  ...props
}: React.ComponentProps<"td">) {
  return (
    <TableRow>
      <TableCell
        className={cn("h-40 p-0 whitespace-normal align-middle", className)}
        colSpan={colSpan}
        {...props}
      >
        <Empty className="gap-3 rounded-none border-0 p-6 md:p-10">
          <EmptyHeader className="gap-3">
            <EmptyMedia className="text-muted-foreground [&_svg]:size-6">
              <InboxIcon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle className="text-base font-normal text-muted-foreground">
              {withoutFinalPeriodText(children)}
            </EmptyTitle>
          </EmptyHeader>
        </Empty>
      </TableCell>
    </TableRow>
  )
}

export {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableEmpty,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
}
