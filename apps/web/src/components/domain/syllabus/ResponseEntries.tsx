"use client"

import { Plus, Trash2 } from "lucide-react"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react"
import { useFieldOptionGroups } from "@/components/domain/syllabus/OptionBankContext"
import { TextOptionsField } from "@/components/domain/syllabus/OptionsButton"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { useUndoToast } from "@/composables/useUndoToast"
import { clippedText, RESPONSE_TEXT_LENGTH, writtenEntries } from "@silabos/shared/lib/responseKinds"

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
  const [crowded, setCrowded] = useState(false)
  const list = useRef<HTMLUListElement>(null)
  const focusAt = useRef<number | null>(null)
  const bankGroups = useFieldOptionGroups()
  const offerUndo = useUndoToast()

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
    setCrowded(false)
    focusAt.current = focus
    const entries = writtenEntries(next)
    if (JSON.stringify(entries) !== JSON.stringify(writtenEntries(rows))) onValueChange(entries)
  }
  const write = (index: number, text: string): void => publish(rows.map((row, position) => (position === index ? oneLine(text) : row)))
  const full = rows.length >= max
  const insertAfter = (index: number): void => {
    if (!full) publish([...rows.slice(0, index + 1), "", ...rows.slice(index + 1)], index + 1)
  }
  const latest = useRef({ rows, publish })
  useEffect(() => {
    latest.current = { rows, publish }
  })
  const remove = (index: number): void => {
    const removed = rows[index]!
    publish(rowsOf(rows.filter((_, position) => position !== index)), Math.max(0, index - 1))
    if (removed.trim() === "") return
    offerUndo("Respuesta quitada", () => {
      const { rows: now, publish: write } = latest.current
      const kept = now.length === 1 && now[0] === "" ? [] : now
      write([...kept.slice(0, index), removed, ...kept.slice(index)], index)
    })
  }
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
    const after = rows.slice(index + 1)
    const fitting = lines.slice(0, Math.max(0, max - before.length - after.length))
    if (fitting.length) publish([...before, ...fitting, ...after])
    setCrowded(fitting.length < lines.length)
  }

  return (
    <div className="flex w-full min-w-0 flex-col gap-2" role="group" aria-label={label} data-response-entries>
      <ul ref={list} className="flex flex-col gap-2">
        {rows.map((row, index) => (
          <li key={index} className="flex min-w-0 items-start gap-2">
            <TextOptionsField groups={disabled ? [] : bankGroups} className="flex-1" onValueChange={(next) => write(index, clippedText(next, RESPONSE_TEXT_LENGTH))}>
              <Textarea
                className="min-h-(--control-height) w-full min-w-0 resize-none py-[calc((var(--control-height)-1lh-2px)/2)]"
                rows={1}
                value={row}
                aria-label={`${label}, respuesta ${index + 1}`}
                maxLength={RESPONSE_TEXT_LENGTH}
                disabled={disabled}
                onChange={(event) => write(index, event.target.value)}
                onKeyDown={(event) => keyDown(event, index)}
                onPaste={(event) => paste(event, index)}
              />
            </TextOptionsField>
            <IconTooltip label={`Quitar la respuesta ${index + 1}`}>
              <Button type="button" variant="outline" size="icon-sm" className="mt-[calc((var(--control-height)-var(--control-height-sm))/2)]" aria-label={`Quitar la respuesta ${index + 1}`} disabled={disabled || (rows.length === 1 && row === "")} onClick={() => remove(index)}>
                <Trash2 aria-hidden="true" />
              </Button>
            </IconTooltip>
          </li>
        ))}
      </ul>
      {crowded ? <p className="text-sm text-destructive-text" role="status" data-entries-notice>{max === 1 ? "Se superó el límite: se admite 1 respuesta" : `Se superó el límite: se admiten ${max} respuestas`}</p> : null}
      <Button type="button" variant="outline" size="sm" className="self-start" disabled={disabled || full} onClick={() => insertAfter(rows.length - 1)}>
        <Plus data-icon="inline-start" aria-hidden="true" />
        Agregar
      </Button>
    </div>
  )
}
