"use client"

import { Plus, X } from "lucide-react"
import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { RESPONSE_TEXT_LENGTH, writtenEntries } from "@silabos/shared/lib/responseKinds"

type ResponseEntriesProps = {
  value: unknown
  label: string
  max: number
  disabled?: boolean
  onValueChange: (value: string[]) => void
}

const rowsOf = (entries: string[]): string[] => (entries.length ? entries : [""])
const oneLine = (text: string): string => text.replace(/\s*[\r\n]+\s*/g, " ")

export function ResponseEntries({ value, label, max, disabled = false, onValueChange }: ResponseEntriesProps) {
  const incoming = writtenEntries(value)
  const incomingKey = JSON.stringify(incoming)
  const [rows, setRows] = useState(() => rowsOf(incoming))
  const [synced, setSynced] = useState(incomingKey)
  const list = useRef<HTMLOListElement>(null)
  const focusAt = useRef<number | null>(null)

  if (synced !== incomingKey) {
    setSynced(incomingKey)
    if (incomingKey !== JSON.stringify(writtenEntries(rows))) setRows(rowsOf(incoming))
  }

  useEffect(() => {
    if (focusAt.current === null) return
    list.current?.querySelectorAll("textarea")[focusAt.current]?.focus()
    focusAt.current = null
  }, [rows])

  const publish = (next: string[], focus: number | null = null): void => {
    setRows(next)
    focusAt.current = focus
    const entries = writtenEntries(next)
    if (JSON.stringify(entries) !== JSON.stringify(writtenEntries(rows))) onValueChange(entries)
  }
  const full = rows.length >= max
  const insertAfter = (index: number): void => {
    if (!full) publish([...rows.slice(0, index + 1), "", ...rows.slice(index + 1)], index + 1)
  }
  const remove = (index: number): void => publish(rowsOf(rows.filter((_, position) => position !== index)), Math.max(0, index - 1))
  const keyDown = (event: KeyboardEvent<HTMLTextAreaElement>, index: number): void => {
    if (event.nativeEvent.isComposing) return
    if (event.key === "Enter") {
      event.preventDefault()
      insertAfter(index)
    } else if (event.key === "Backspace" && rows[index] === "" && rows.length > 1) {
      event.preventDefault()
      remove(index)
    }
  }
  const paste = (event: ClipboardEvent<HTMLTextAreaElement>, index: number): void => {
    const lines = writtenEntries(event.clipboardData.getData("text").split(/\r?\n/))
    if (lines.length < 2) return
    event.preventDefault()
    const before = rows.slice(0, rows[index] === "" ? index : index + 1)
    publish([...before, ...lines, ...rows.slice(index + 1)].slice(0, max))
  }

  return (
    <div className="flex w-full min-w-0 flex-col gap-2" role="group" aria-label={label} data-response-entries>
      <ol ref={list} className="flex flex-col gap-2">
        {rows.map((row, index) => (
          <li key={index} className="flex min-w-0 items-start gap-2">
            <span className="w-6 shrink-0 pt-2 text-right text-base text-muted-foreground" aria-hidden="true">{index + 1}.</span>
            <Textarea
              className="min-h-9 min-w-0 flex-1 resize-none bg-background"
              rows={1}
              value={row}
              aria-label={`${label}, respuesta ${index + 1}`}
              maxLength={RESPONSE_TEXT_LENGTH}
              disabled={disabled}
              onChange={(event) => publish(rows.map((text, position) => (position === index ? oneLine(event.target.value) : text)))}
              onKeyDown={(event) => keyDown(event, index)}
              onPaste={(event) => paste(event, index)}
            />
            <Button type="button" variant="ghost" size="sm" className="mt-1.5" aria-label={`Quitar la respuesta ${index + 1}`} disabled={disabled || (rows.length === 1 && row === "")} onClick={() => remove(index)}>
              <X data-icon="inline-start" aria-hidden="true" />
              Quitar
            </Button>
          </li>
        ))}
      </ol>
      <Button type="button" variant="outline" size="sm" className="ml-8 self-start" disabled={disabled || full} onClick={() => insertAfter(rows.length - 1)}>
        <Plus data-icon="inline-start" aria-hidden="true" />
        Agregar
      </Button>
    </div>
  )
}
