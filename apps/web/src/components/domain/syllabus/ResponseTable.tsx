"use client"

import { Plus, TableCellsMerge, TableCellsSplit, Trash2 } from "lucide-react"
import { Fragment, useEffect, useId, useRef, useState, type MouseEvent } from "react"
import { Fold } from "@/components/domain/Fold"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { BELOW_HOURS, budgetShown, HoursBudget } from "@/components/domain/syllabus/HoursBudget"
import { cellProps, renderFreeText, tableColumnWidths } from "@/components/domain/syllabus/freeTextRender"
import { LibraryCatalogSearch } from "@/components/domain/syllabus/LibraryCatalogSearch"
import { ResponseAnswer } from "@/components/domain/syllabus/ResponseAnswer"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { FieldContext, useFieldError } from "@/components/ui/field-context"
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table"
import { templateRuntime } from "@/lib/blocks/runtime"
import { stableJson } from "@/lib/stableJson"
import { withBook } from "@/lib/tableBooks"
import { useUndoToast } from "@/composables/useUndoToast"
import { cn, withoutFinalPeriod } from "@/lib/utils"
import { missingCells, RESPONSE_TEXT_LENGTH, responseAnswered, responseAttrs, responseProblem, wrongCells, type ResponseAttrs } from "@silabos/shared/lib/responseKinds"
import { autoText, cellName, filledAutos, isMark, marksWith, MAX_ROWS, MAX_TABLES, placedCells, repeatOf, responseId, tableAnswered, tableChecks, tableCopies, tableResponses, type CellAnswer, type Repeat, type TableAnswers, type TableCopy, type TableLine } from "@silabos/shared/lib/responseTable"
import { bookCells } from "@silabos/shared/lib/tableBooks"
import { joinedBelow, joinedCells, joinedText, joinId, rowJoined, rowSeparated, withoutRow } from "@silabos/shared/lib/tableJoins"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

type ResponseTableProps = {
  table: DocumentNode
  value: unknown
  label: string
  required?: boolean
  disabled?: boolean
  askFor?: string
  onValueChange: (value: Record<string, unknown>) => void
}

type CopyProps = Omit<ResponseTableProps, "value" | "required" | "onValueChange"> & {
  copy: TableCopy
  missing: CellAnswer[]
  onAnswersChange: (answers: TableAnswers) => void
}

const COLUMN_REM = 5.5
const ANSWER_LOOK = "bg-background [--card:var(--answer-hover)] [--muted:var(--answer-hover)] [--answer-hover:color-mix(in_oklab,var(--background),var(--foreground)_5%)]"
const MARK_LOOK = "relative h-11 min-w-12"
const JOIN_LOOK = "group/cell relative cursor-text"
const JOIN_BUTTON = "pointer-events-none absolute left-1/2 z-10 h-6 -translate-x-1/2 bg-popover px-2 text-xs opacity-0 shadow-surface group-focus-within/cell:pointer-events-auto group-focus-within/cell:opacity-100 group-hover/cell:pointer-events-auto group-hover/cell:opacity-100"
const HEAD_LOOK = "font-medium break-normal"
const WRITTEN = new Set(["texto", "numero"])

const cellLook = (cell: DocumentNode) => {
  const { style, ...spans } = cellProps(cell)
  return { ...spans, style: style?.backgroundColor && !style.color ? { ...style, color: "var(--document-text)" } : style }
}

const focusAnswer = ({ target, currentTarget }: MouseEvent<HTMLElement>): void => {
  if (target === currentTarget) currentTarget.querySelector("textarea")?.focus()
}

const lettered = (node: DocumentNode): boolean => (node.type === "text" ? Boolean(node.text?.trim()) : (node.content ?? []).some(lettered))

const variable = (id: string): string => templateRuntime().variables[id] ?? ""

const copySummary = (copy: TableCopy): string => {
  for (const line of copy.lines.filter((held) => !held.repeat))
    for (const cell of line.row.content ?? [])
      for (const response of tableResponses(cell)) {
        const value = line.answers[responseId(response)]
        if (typeof value === "string" && value.trim()) return value.trim()
      }
  return ""
}

const shifted = (open: string[], removed: number): string[] =>
  open.map(Number).filter((index) => index !== removed).map((index) => String(index > removed ? index - 1 : index))

const rowsIn = (copy: TableCopy, repeat: Repeat): TableAnswers[] => copy.lines.filter((line) => line.repeat?.id === repeat.id).map((line) => line.answers)

const without = (answers: TableAnswers, ids: string[]): TableAnswers => Object.fromEntries(Object.entries(answers).filter(([id]) => !ids.includes(id)))

const withAnswer = (answers: TableAnswers, cell: ResponseAttrs, id: string, next: unknown): TableAnswers => {
  const { [id]: _previous, ...others } = answers
  void _previous
  return responseAnswered({ ...cell, value: next }) ? { ...others, [id]: next } : others
}

const missingCount = (copy: TableCopy, missing: CellAnswer[]): number =>
  new Set(
    missing.flatMap(({ line, response }) => {
      const position = copy.lines.indexOf(line)
      const id = responseId(response)
      return position < 0 ? [] : [`${position} ${isMark(response) ? marksWith(line.row, id)[0] : id}`]
    }),
  ).size

function CopyTable({ table, copy, missing, label, disabled = false, askFor, onAnswersChange }: CopyProps) {
  const field = useFieldError()
  const errorId = useId()
  const [typing, setTyping] = useState<string | null>(null)
  const repeats = (table.content ?? []).map(repeatOf).filter((repeat) => repeat !== null)
  const columns = Math.max(1, ...placedCells(table).map(({ column, colspan }) => column + colspan))
  const widths = tableColumnWidths(table) ?? Array.from({ length: columns }, () => 1)
  const total = widths.reduce((sum, width) => sum + width, 0)
  const copyName = repeatOf(table) ? `tabla ${copy.index + 1}` : ""

  const writeRows = (repeat: Repeat, rows: TableAnswers[]): void => onAnswersChange({ ...copy.answers, [repeat.id]: rows })
  const offerUndo = useUndoToast()
  const latest = useRef({ copy, onAnswersChange })
  useEffect(() => {
    latest.current = { copy, onAnswersChange }
  })

  const removeRow = (repeat: Repeat, index: number): void => {
    const before = rowsIn(copy, repeat)
    const removed = before[index]!
    const after = withoutRow(before, index)
    writeRows(repeat, after)
    if (!tableAnswered(removed)) return
    offerUndo("Fila quitada", () => {
      const now = latest.current
      const rows = rowsIn(now.copy, repeat)
      const restored = stableJson(rows) === stableJson(after) ? before : [...rows.slice(0, index), removed, ...rows.slice(index)]
      now.onAnswersChange({ ...now.copy.answers, [repeat.id]: restored })
    })
  }

  const cellOf = (response: DocumentNode, { answers }: TableLine): ResponseAttrs => ({ ...responseAttrs(response), value: answers[responseId(response)] ?? null })

  const answer = (response: DocumentNode, line: TableLine, align: unknown, place: string) => {
    const { row, repeat, index } = line
    const id = responseId(response)
    const cell = cellOf(response, line)
    const name = [cellName(table, id) || label, copyName, repeat ? `fila ${index + 1}` : ""].filter(Boolean).join(", ")
    const others = isMark(response) ? marksWith(row, id).filter((mark) => mark !== id) : []
    const written = (held: TableAnswers, next: unknown): TableAnswers => withAnswer(without(held, others), cell, id, next)
    const write = (next: unknown): void => {
      setTyping(place)
      if (repeat) writeRows(repeat, rowsIn(copy, repeat).map((held, position) => (position === index ? written(held, next) : held)))
      else onAnswersChange(written(copy.answers, next))
    }
    return <ResponseAnswer key={id} attrs={cell} label={name} inCell align={align} disabled={disabled} askFor={askFor} onValueChange={write} />
  }

  const fixed = (cell: DocumentNode, line: TableLine) =>
    (cell.content ?? [])
      .flatMap((block) => filledAutos(block, (auto) => autoText(table, auto, copy, line)))
      .map((block, index) => <div key={index}>{renderFreeText(block, { variable, screenText: true })}</div>)

  const joinButtons = (cell: DocumentNode, { repeat, index }: TableLine, below: number) => {
    if (!repeat || disabled) return null
    const [response] = tableResponses(cell)
    const rows = rowsIn(copy, repeat)
    const name = `${[cellName(table, joinId(cell)) || label, copyName].filter(Boolean).join(", ")}, fila ${index + 1}`
    return (
      <>
        {index > 0 && joinedText(rows, index, response!).length <= RESPONSE_TEXT_LENGTH ? (
          <Button type="button" variant="outline" size="sm" className={cn(JOIN_BUTTON, "-top-3")} aria-label={`Unir con la de arriba: ${name}`} onClick={() => writeRows(repeat, rowJoined(rows, index, response!))}>
            <TableCellsMerge data-icon="inline-start" aria-hidden="true" />
            Unir con la de arriba
          </Button>
        ) : null}
        {below > 0 ? (
          <Button type="button" variant="outline" size="sm" className={cn(JOIN_BUTTON, "bottom-1")} aria-label={`Separar: ${name}`} onClick={() => writeRows(repeat, rowSeparated(rows, index, response!))}>
            <TableCellsSplit data-icon="inline-start" aria-hidden="true" />
            Separar
          </Button>
        ) : null}
      </>
    )
  }

  const removeCell = ({ repeat, index }: TableLine) => {
    if (!repeat) return null
    const rows = rowsIn(copy, repeat)
    return (
      <TableCell className="w-12 px-1 text-center align-middle">
        <IconTooltip label="Quitar fila">
          <Button type="button" variant="outline" size="icon-sm" disabled={disabled || rows.length <= 1} aria-label={[`Quitar fila ${index + 1}`, copyName].filter(Boolean).join(", ")} onClick={() => removeRow(repeat, index)}>
            <Trash2 aria-hidden="true" />
          </Button>
        </IconTooltip>
      </TableCell>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-3 [&_[data-slot=table-container]]:bg-transparent [&_[data-slot=table-container]]:isolate [&_[data-slot=table-container]]:p-1 [&_[data-slot=table-container]]:shadow-none! [&_[data-slot=table-container]]:ring-0" data-table-copy>
      <div className="-m-1">
        <Table label={[label, copyName].filter(Boolean).join(", ")} cards={false} style={{ minWidth: `${columns * COLUMN_REM}rem` }} data-response-table="">
          <colgroup>
            {widths.map((width, index) => (
              <col key={index} style={{ width: `${(width / total) * 100}%` }} />
            ))}
            {repeats.length > 0 ? <col className="w-12" /> : null}
          </colgroup>
          <TableBody>
            {copy.lines.map((line, lineIndex) => (
              <TableRow key={lineIndex} className="border-0 hover:bg-transparent">
                {(line.row.content ?? []).map((cell, cellIndex) => {
                  const id = joinId(cell)
                  if (id && joinedCells(line).includes(id)) return null
                  const below = id ? joinedBelow(copy.lines, lineIndex, id) : 0
                  const responses = tableResponses(cell)
                  const lacking = missing.some((held) => held.line === line && responses.some((response) => responseId(response) === responseId(held.response)))
                  const place = `${lineIndex} ${cellIndex}`
                  const problem = typing === place ? null : (responses.map((response) => responseProblem(cellOf(response, line))).find((found) => found !== null) ?? null)
                  const problemId = `${errorId}-${lineIndex}-${cellIndex}`
                  const written = responses.length > 0 && responses.every((response) => isMark(response) || WRITTEN.has(String(response.attrs?.kind)))
                  return (
                    <TableCell key={cellIndex} {...cellLook(cell)} {...(below > 0 ? { rowSpan: below + 1 } : {})} className={cn("border px-2 py-2 align-middle", responses.length > 0 ? cn(ANSWER_LOOK, responses.some(isMark) && MARK_LOOK, id && JOIN_LOOK) : lettered(cell) && HEAD_LOOK)} onClick={id ? focusAnswer : undefined} data-editable-cell={written ? "" : undefined} data-answer-cell={responses.length > 0 ? "" : undefined} data-missing-cell={lacking || problem ? "" : undefined} onBlur={() => setTyping(null)}>
                      {responses.length > 0 ? (
                        <FieldContext.Provider value={problem ? { errorId: problemId, invalid: true } : field && { ...field, invalid: lacking }}>
                          {responses.map((response) => answer(response, line, cell.attrs?.textAlign, place))}
                        </FieldContext.Provider>
                      ) : (
                        fixed(cell, line)
                      )}
                      {problem ? (
                        <p id={problemId} className="px-2 pt-1 text-left text-sm break-words text-destructive-text" data-cell-problem="">
                          {withoutFinalPeriod(problem)}
                        </p>
                      ) : null}
                      {id ? joinButtons(cell, line, below) : null}
                    </TableCell>
                  )
                })}
                {removeCell(line)}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {repeats.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {repeats.map((repeat) => {
            const rows = rowsIn(copy, repeat)
            const books = repeat.library ? bookCells(table, repeat) : []
            const full = disabled || rows.length >= MAX_ROWS
            return (
              <Fragment key={repeat.id}>
                <Button type="button" variant="outline" size="sm" className="w-fit" disabled={full} onClick={() => writeRows(repeat, [...rows, {}])}>
                  <Plus data-icon="inline-start" aria-hidden="true" />
                  Agregar fila
                </Button>
                {books.length > 0 ? <LibraryCatalogSearch disabled={full} onPick={(book) => writeRows(repeat, withBook(rows, books, book))} /> : null}
              </Fragment>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

export function ResponseTable({ table, value, required = true, onValueChange, ...shared }: ResponseTableProps) {
  const [removing, setRemoving] = useState<number | null>(null)
  const [added, setAdded] = useState<number | null>(null)
  const repeat = repeatOf(table)
  const copies = tableCopies(table, value)
  const invalid = useFieldError()?.invalid === true
  const missing = invalid && required ? missingCells(copies, true) : []
  const pending = invalid ? [...missing, ...wrongCells(copies)] : []
  const lacking = (): string[] => copies.filter((copy) => missingCount(copy, pending) > 0).map(({ index }) => String(index))
  const [open, setOpen] = useState<string[]>(() => (copies.length === 1 ? ["0"] : lacking()))
  const [warned, setWarned] = useState(invalid)
  if (warned !== invalid) {
    setWarned(invalid)
    if (invalid) setOpen((held) => [...new Set([...held, ...lacking()])])
  }
  const answers = copies.map((copy) => copy.answers)
  const budgets = tableChecks(table, value, templateRuntime().variables).filter(budgetShown)

  const writeCopies = (next: TableAnswers[]): void => {
    if (repeat) onValueChange({ [repeat.id]: next })
    else onValueChange(next[0] ?? {})
  }
  const remove = (index: number): void => {
    writeCopies(answers.filter((_, position) => position !== index))
    setOpen((held) => shifted(held, index))
    setRemoving(null)
  }
  const add = (): void => {
    writeCopies([...answers, {}])
    setOpen((held) => [...held, String(copies.length)])
    setAdded(copies.length)
  }
  const copyTable = (copy: TableCopy) => (
    <CopyTable key={copy.index} {...shared} table={table} copy={copy} missing={missing} onAnswersChange={(next) => writeCopies(answers.map((held, position) => (position === copy.index ? next : held)))} />
  )

  return (
    <div className={cn("flex min-w-0 flex-col gap-6", budgets.length > 0 && BELOW_HOURS)}>
      <HoursBudget checks={budgets} />
      {repeat ? (
        <Accordion type="multiple" value={open} onValueChange={setOpen} className="flex min-w-0 flex-col" data-table-copies="">
          {copies.map((copy) => {
            const summary = copySummary(copy)
            const count = missingCount(copy, pending)
            return (
              <AccordionItem key={copy.index} value={String(copy.index)} className="min-w-0">
                <div className="flex min-w-0 items-center gap-2 [&>h3]:min-w-0 [&>h3]:flex-1">
                  <AccordionTrigger className="min-w-0 py-2 hover:no-underline">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="shrink-0">Tabla {copy.index + 1}</span>
                      {summary ? <span className="truncate font-normal text-muted-foreground">{summary}</span> : null}
                      {count > 0 ? (
                        <Badge variant="destructive" data-missing-count="">
                          {count}
                          <span className="sr-only"> por completar</span>
                        </Badge>
                      ) : null}
                    </span>
                  </AccordionTrigger>
                  {copies.length > 1 ? (
                    <IconTooltip label={`Quitar tabla ${copy.index + 1}`}>
                      <Button type="button" variant="outline" size="icon-sm" className="shrink-0" disabled={shared.disabled} aria-label={`Quitar tabla ${copy.index + 1}`} onClick={() => (tableAnswered(copy.answers) ? setRemoving(copy.index) : remove(copy.index))}>
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </IconTooltip>
                  ) : null}
                </div>
                <Fold open={open.includes(String(copy.index))} entering={added === copy.index} className="-mx-1">
                  <AccordionContent forceMount hidden={false} className="px-1 pt-1 pb-4">
                    {copyTable(copy)}
                  </AccordionContent>
                </Fold>
              </AccordionItem>
            )
          })}
        </Accordion>
      ) : (
        copies.map(copyTable)
      )}
      {repeat ? (
        <Button type="button" variant="outline" className="w-fit" disabled={shared.disabled || copies.length >= MAX_TABLES} onClick={add}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Agregar tabla
        </Button>
      ) : null}
      <AlertDialog open={removing !== null} onOpenChange={(shown) => { if (!shown) setRemoving(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Quitar la tabla {(removing ?? 0) + 1}?</AlertDialogTitle>
            <AlertDialogDescription>Se eliminará su contenido.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => remove(removing!)}>Quitar tabla</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
