"use client"

import dynamic from "next/dynamic"
import { Plus, Trash2 } from "lucide-react"
import type { ReactNode } from "react"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { focusCellControl } from "@/lib/cellFocus"
import { cloneResponse } from "@/lib/fieldResponses"
import { MAX_TABLE_ROWS, cellColumns, cellText, columnNames, headerRowCount, nodeText, withCellText } from "@/lib/fieldSegments"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

const FreeTextEditor = dynamic(() => import("@/components/domain/syllabus/FreeTextEditor").then((module) => module.FreeTextEditor), {
  loading: () => <Skeleton className="h-9 w-full" />,
})

type TableFormProps = {
  id: string
  label: string
  table: DocumentNode
  newRow?: DocumentNode | null
  disabled?: boolean
  onChange: (table: DocumentNode) => void
}

const spanOf = (cell: DocumentNode, name: "colspan" | "rowspan"): number => Math.max(1, Number(cell.attrs?.[name] ?? 1) || 1)

export function TableForm({ id, label, table, newRow = null, disabled = false, onChange }: TableFormProps) {
  const rows = table.content ?? []
  const headers = headerRowCount(table)
  const starts = cellColumns(table)
  const names = columnNames(table)
  const bodyCount = rows.length - headers
  const growing = newRow !== null

  const replaceRow = (rowIndex: number, next: DocumentNode): void => {
    if (!disabled) onChange({ ...table, content: rows.map((row, index) => (index === rowIndex ? next : row)) })
  }
  const replaceCell = (rowIndex: number, cellIndex: number, next: DocumentNode): void => {
    const row = rows[rowIndex]!
    replaceRow(rowIndex, { ...row, content: (row.content ?? []).map((cell, index) => (index === cellIndex ? next : cell)) })
  }
  const addRow = (): void => {
    if (!disabled && newRow && rows.length < MAX_TABLE_ROWS) onChange({ ...table, content: [...rows, cloneResponse(newRow)] })
  }
  const removeRow = (rowIndex: number): void => {
    if (!disabled && bodyCount > 1) onChange({ ...table, content: rows.filter((_, index) => index !== rowIndex) })
  }

  const cellControl = (cell: DocumentNode, rowIndex: number, cellIndex: number, name: string): ReactNode => {
    const controlId = `${id}-${rowIndex}-${cellIndex}`
    const text = cellText(cell)
    if (text !== null) {
      return (
        <Textarea
          id={controlId}
          value={text}
          disabled={disabled}
          aria-label={name}
          className="min-h-9 border-transparent bg-transparent shadow-none"
          onChange={(event) => replaceCell(rowIndex, cellIndex, withCellText(cell, event.target.value))}
        />
      )
    }
    return (
      <FreeTextEditor
        id={controlId}
        label={name}
        value={{ type: "doc", content: cell.content ?? [] }}
        disabled={disabled}
        toolbar={false}
        bare
        plainPaste
        allowTables={false}
        lockTables
        onValueChange={(next) => replaceCell(rowIndex, cellIndex, { ...cell, content: next.content ?? [] })}
      />
    )
  }

  const bodyRow = (row: DocumentNode, rowIndex: number): ReactNode => {
    const number = rowIndex - headers + 1
    return (
      <TableRow key={rowIndex}>
        {(row.content ?? []).map((cell, cellIndex) => {
          const colSpan = spanOf(cell, "colspan")
          const rowSpan = spanOf(cell, "rowspan")
          const column = starts[rowIndex]![cellIndex]!
          if (cell.type === "tableHeader") {
            return (
              <TableCell key={cellIndex} colSpan={colSpan} rowSpan={rowSpan} className="align-top text-sm font-medium">
                {nodeText(cell).trim()}
              </TableCell>
            )
          }
          return (
            <TableCell key={cellIndex} colSpan={colSpan} rowSpan={rowSpan} className="min-w-40 align-top">
              {cellControl(cell, rowIndex, cellIndex, `${names[column] || `Columna ${column + 1}`}, fila ${number}`)}
            </TableCell>
          )
        })}
        {growing ? (
          <TableCell className="w-10 align-top" data-sticky-end="">
            <IconTooltip label={`Quitar fila ${number}`}>
              <span className="inline-flex">
                <Button type="button" variant="ghost" size="icon-sm" disabled={disabled || bodyCount <= 1} aria-label={`Quitar fila ${number}`} onClick={() => removeRow(rowIndex)}>
                  <Trash2 aria-hidden="true" />
                </Button>
              </span>
            </IconTooltip>
          </TableCell>
        ) : null}
      </TableRow>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-3" onMouseDown={(event) => focusCellControl(event.nativeEvent)}>
      <Table label={label} cards={false}>
        {headers > 0 ? (
          <TableHeader>
            {rows.slice(0, headers).map((row, rowIndex) => (
              <TableRow key={rowIndex}>
                {(row.content ?? []).map((cell, cellIndex) => (
                  <TableHead key={cellIndex} colSpan={spanOf(cell, "colspan")} rowSpan={spanOf(cell, "rowspan")} className="h-auto border-b py-2 whitespace-normal">
                    {nodeText(cell).trim()}
                  </TableHead>
                ))}
                {growing && rowIndex === 0 ? (
                  <TableHead rowSpan={headers} className="w-10 border-b" data-sticky-end="">
                    <span className="sr-only">Acciones</span>
                  </TableHead>
                ) : null}
              </TableRow>
            ))}
          </TableHeader>
        ) : null}
        <TableBody>{rows.map((row, rowIndex) => (rowIndex < headers ? null : bodyRow(row, rowIndex)))}</TableBody>
      </Table>
      {growing ? (
        <Button type="button" variant="outline" size="sm" className="w-fit" disabled={disabled || rows.length >= MAX_TABLE_ROWS} onClick={addRow}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Agregar fila
        </Button>
      ) : null}
    </div>
  )
}
