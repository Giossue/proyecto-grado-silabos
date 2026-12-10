"use client"

import { cellProps, renderFreeText, tableColumnWidths } from "@/components/domain/syllabus/freeTextRender"
import { ResponseAnswer } from "@/components/domain/syllabus/ResponseAnswer"
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table"
import { responseAnswered, responseAttrs, type ResponseAttrs } from "@silabos/shared/lib/responseKinds"
import { cellName, responseId, tableAnswers, tableResponses } from "@silabos/shared/lib/responseTable"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { templateRuntime } from "@/lib/blocks/runtime"
import { cn } from "@/lib/utils"

type ResponseTableProps = {
  table: DocumentNode
  value: unknown
  label: string
  disabled?: boolean
  askFor?: string
  onValueChange: (value: Record<string, unknown>) => void
}

const WRITTEN = new Set(["texto", "numero"])

const cellLook = (cell: DocumentNode) => {
  const { style, ...spans } = cellProps(cell)
  return { ...spans, style: style?.backgroundColor && !style.color ? { ...style, color: "var(--document-text)" } : style }
}

const variable = (id: string): string => templateRuntime().variables[id] ?? ""

export function ResponseTable({ table, value, label, disabled = false, askFor, onValueChange }: ResponseTableProps) {
  const answers = tableAnswers(value)
  const widths = tableColumnWidths(table)
  const total = (widths ?? []).reduce((sum, width) => sum + width, 0)

  const write = (cell: ResponseAttrs, id: string, next: unknown): void => {
    const { [id]: _previous, ...others } = answers
    void _previous
    onValueChange(responseAnswered({ ...cell, value: next }) ? { ...others, [id]: next } : others)
  }

  const answer = (response: DocumentNode) => {
    const id = responseId(response)
    const cell: ResponseAttrs = { ...responseAttrs(response), value: answers[id] ?? null }
    return <ResponseAnswer key={id} attrs={cell} label={cellName(table, id) || label} inCell disabled={disabled} askFor={askFor} onValueChange={(next) => write(cell, id, next)} />
  }

  return (
    <Table label={label} cards={false} className={cn("min-w-160", widths && "table-fixed")} data-response-table="">
      {widths ? (
        <colgroup>
          {widths.map((width, index) => (
            <col key={index} style={{ width: `${(width / total) * 100}%` }} />
          ))}
        </colgroup>
      ) : null}
      <TableBody>
        {(table.content ?? []).map((row, rowIndex) => (
          <TableRow key={rowIndex} className="hover:bg-transparent">
            {(row.content ?? []).map((cell, cellIndex) => {
              const responses = tableResponses(cell)
              const written = responses.length > 0 && responses.every((response) => WRITTEN.has(String(response.attrs?.kind)))
              return (
                <TableCell key={cellIndex} {...cellLook(cell)} className="border px-3 py-2 align-middle" data-editable-cell={written ? "" : undefined} data-answer-cell={responses.length > 0 ? "" : undefined}>
                  {responses.length > 0 ? responses.map(answer) : (cell.content ?? []).map((block, index) => <div key={index}>{renderFreeText(block, { variable, screenText: true })}</div>)}
                </TableCell>
              )
            })}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
