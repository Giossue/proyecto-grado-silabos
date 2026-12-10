"use client"

import { Plus, Trash2 } from "lucide-react"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { cellProps, renderFreeText, tableColumnWidths } from "@/components/domain/syllabus/freeTextRender"
import { ResponseAnswer } from "@/components/domain/syllabus/ResponseAnswer"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table"
import { responseAnswered, responseAttrs, type ResponseAttrs } from "@silabos/shared/lib/responseKinds"
import { cellName, leastRows, MAX_ROWS, placedCells, responseId, ROW_NAME, rowRepeat, tableAnswers, tableResponses, teacherLines, type RowRepeat, type TableAnswers } from "@silabos/shared/lib/responseTable"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { templateRuntime } from "@/lib/blocks/runtime"

type ResponseTableProps = {
  table: DocumentNode
  value: unknown
  label: string
  disabled?: boolean
  askFor?: string
  onValueChange: (value: Record<string, unknown>) => void
}

const COLUMN_REM = 6
const WRITTEN = new Set(["texto", "numero"])

const nameOf = (repeat: RowRepeat): string => repeat.name ?? ROW_NAME

const cellLook = (cell: DocumentNode) => {
  const { style, ...spans } = cellProps(cell)
  return { ...spans, style: style?.backgroundColor && !style.color ? { ...style, color: "var(--document-text)" } : style }
}

const variable = (id: string): string => templateRuntime().variables[id] ?? ""

export function ResponseTable({ table, value, label, disabled = false, askFor, onValueChange }: ResponseTableProps) {
  const answers = tableAnswers(value)
  const lines = teacherLines(table, value)
  const repeats = (table.content ?? []).map(rowRepeat).filter((repeat) => repeat !== null)
  const columns = Math.max(1, ...placedCells(table).map(({ column, colspan }) => column + colspan))
  const widths = tableColumnWidths(table) ?? Array.from({ length: columns }, () => 1)
  const total = widths.reduce((sum, width) => sum + width, 0)

  const rowsOf = (repeat: RowRepeat): TableAnswers[] => lines.filter((line) => line.repeat?.id === repeat.id).map((line) => line.answers)
  const writeRows = (repeat: RowRepeat, rows: TableAnswers[]): void => onValueChange({ ...answers, [repeat.id]: rows })
  const changed = (row: TableAnswers, cell: ResponseAttrs, id: string, next: unknown): TableAnswers => {
    const { [id]: _previous, ...others } = row
    void _previous
    return responseAnswered({ ...cell, value: next }) ? { ...others, [id]: next } : others
  }

  const answer = (response: DocumentNode, { answers: row, repeat, index }: (typeof lines)[number]) => {
    const id = responseId(response)
    const cell: ResponseAttrs = { ...responseAttrs(response), value: row[id] ?? null }
    const name = cellName(table, id) || label
    const write = (next: unknown): void => {
      if (repeat) writeRows(repeat, rowsOf(repeat).map((other, position) => (position === index ? changed(other, cell, id, next) : other)))
      else onValueChange(changed(answers, cell, id, next))
    }
    return <ResponseAnswer key={id} attrs={cell} label={repeat ? `${name}, ${nameOf(repeat)} ${index + 1}` : name} inCell disabled={disabled} askFor={askFor} onValueChange={write} />
  }

  const removeCell = ({ repeat, index }: (typeof lines)[number]) => {
    if (!repeat) return <TableCell className="w-12 border" data-sticky-end="" />
    const tip = `Quitar ${nameOf(repeat)}`
    return (
      <TableCell className="w-12 border px-1 text-center align-middle" data-sticky-end="">
        <IconTooltip label={tip}>
          <Button type="button" variant="ghost" size="icon-sm" disabled={disabled || rowsOf(repeat).length <= leastRows(repeat)} aria-label={`${tip} ${index + 1}`} onClick={() => writeRows(repeat, rowsOf(repeat).filter((_, position) => position !== index))}>
            <Trash2 aria-hidden="true" />
          </Button>
        </IconTooltip>
      </TableCell>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <Table label={label} cards={false} className="table-fixed" style={{ minWidth: `${columns * COLUMN_REM}rem` }} data-response-table="">
        <colgroup>
          {widths.map((width, index) => (
            <col key={index} style={{ width: `${(width / total) * 100}%` }} />
          ))}
          {repeats.length > 0 ? <col className="w-12" /> : null}
        </colgroup>
        <TableBody>
          {lines.map((line, lineIndex) => (
            <TableRow key={lineIndex} className="hover:bg-transparent">
              {(line.row.content ?? []).map((cell, cellIndex) => {
                const responses = tableResponses(cell)
                const written = responses.length > 0 && responses.every((response) => WRITTEN.has(String(response.attrs?.kind)))
                return (
                  <TableCell key={cellIndex} {...cellLook(cell)} className="border px-3 py-2 align-middle" data-editable-cell={written ? "" : undefined} data-answer-cell={responses.length > 0 ? "" : undefined}>
                    {responses.length > 0 ? responses.map((response) => answer(response, line)) : (cell.content ?? []).map((block, index) => <div key={index}>{renderFreeText(block, { variable, screenText: true })}</div>)}
                  </TableCell>
                )
              })}
              {repeats.length > 0 ? removeCell(line) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {repeats.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {repeats.map((repeat) => (
            <Button key={repeat.id} type="button" variant="outline" size="sm" className="w-fit" disabled={disabled || rowsOf(repeat).length >= (repeat.max ?? MAX_ROWS)} onClick={() => writeRows(repeat, [...rowsOf(repeat), {}])}>
              <Plus data-icon="inline-start" aria-hidden="true" />
              Agregar {nameOf(repeat)}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
