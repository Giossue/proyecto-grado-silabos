"use client"

import { Circle, ClipboardList, GripVertical, Plus, Square, X } from "lucide-react"
import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { RESPONSE_MAX_OPTIONS, RESPONSE_OPTION_LENGTH, nextOptionKey, type ResponseOption } from "@silabos/shared/lib/responseKinds"

export type OptionMarker = "radio" | "check" | "number"

type TemplateFormOptionsProps = {
  value: ResponseOption[]
  marker: OptionMarker
  disabled?: boolean
  onValueChange: (value: ResponseOption[]) => void
}

const tidy = (title: string): string => title.replace(/\s+/g, " ").trim()
const sameTitle = (left: string, right: string): boolean => tidy(left).toLowerCase() === tidy(right).toLowerCase()
const repeats = (rows: ResponseOption[], index: number): boolean => tidy(rows[index]!.title) !== "" && rows.findIndex((row) => sameTitle(row.title, rows[index]!.title)) < index
const clean = (rows: ResponseOption[]): ResponseOption[] =>
  rows.filter((row, index) => tidy(row.title) !== "" && !repeats(rows, index)).map((row) => ({ const: row.const, title: tidy(row.title) }))
const rowsOf = (value: ResponseOption[]): ResponseOption[] => (value.length ? value.map((row) => ({ ...row })) : [{ const: nextOptionKey([]), title: "" }])
const lines = (text: string): string[] => text.split(/\r?\n/).map(tidy).filter(Boolean)
const withTitles = (rows: ResponseOption[], titles: string[]): ResponseOption[] =>
  titles.reduce<ResponseOption[]>((next, title) => (next.length >= RESPONSE_MAX_OPTIONS ? next : [...next, { const: nextOptionKey(next), title: title.slice(0, RESPONSE_OPTION_LENGTH) }]), rows)

function Marker({ marker, index }: { marker: OptionMarker; index: number }) {
  if (marker === "number") return <span className="w-5 shrink-0 text-right text-sm text-muted-foreground" aria-hidden="true">{index + 1}.</span>
  const Icon = marker === "check" ? Square : Circle
  return <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
}

export function TemplateFormOptions({ value, marker, disabled = false, onValueChange }: TemplateFormOptionsProps) {
  const [rows, setRows] = useState<ResponseOption[]>(() => rowsOf(value))
  const [synced, setSynced] = useState(() => JSON.stringify(value))
  const [pasting, setPasting] = useState(false)
  const [pasted, setPasted] = useState("")
  const [dragged, setDragged] = useState<number | null>(null)
  const list = useRef<HTMLUListElement | null>(null)
  const focusAt = useRef<number | null>(null)
  const incoming = JSON.stringify(value)

  if (synced !== incoming) {
    setSynced(incoming)
    if (incoming !== JSON.stringify(clean(rows))) setRows(rowsOf(value))
  }

  useEffect(() => {
    if (focusAt.current === null) return
    list.current?.querySelectorAll<HTMLInputElement>("input")[focusAt.current]?.focus()
    focusAt.current = null
  }, [rows])

  const publish = (next: ResponseOption[], focus: number | null = null): void => {
    setRows(next)
    focusAt.current = focus
    const cleaned = clean(next)
    if (JSON.stringify(cleaned) !== JSON.stringify(clean(rows))) {
      setSynced(JSON.stringify(cleaned))
      onValueChange(cleaned)
    }
  }
  const full = rows.length >= RESPONSE_MAX_OPTIONS
  const repeated = rows.find((_, index) => repeats(rows, index))
  const write = (index: number, title: string): void => publish(rows.map((row, position) => (position === index ? { ...row, title } : row)))
  const insertAfter = (index: number): void => {
    if (full) return
    publish([...rows.slice(0, index + 1), { const: nextOptionKey(rows), title: "" }, ...rows.slice(index + 1)], index + 1)
  }
  const remove = (index: number): void => {
    const next = rows.filter((_, position) => position !== index)
    publish(next.length ? next : rowsOf([]), Math.max(0, index - 1))
  }
  const move = (from: number, to: number): void => {
    if (to < 0 || to >= rows.length || from === to) return
    const next = [...rows]
    const [row] = next.splice(from, 1)
    next.splice(to, 0, row!)
    publish(next, to)
  }
  const keyDown = (event: KeyboardEvent<HTMLInputElement>, index: number): void => {
    if (event.key === "Enter") {
      event.preventDefault()
      insertAfter(index)
    } else if (event.key === "Backspace" && rows[index]!.title === "" && rows.length > 1) {
      event.preventDefault()
      remove(index)
    } else if (event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault()
      move(index, index + (event.key === "ArrowUp" ? -1 : 1))
    }
  }
  const paste = (event: ClipboardEvent<HTMLInputElement>, index: number): void => {
    const titles = lines(event.clipboardData.getData("text"))
    if (titles.length < 2) return
    event.preventDefault()
    const kept = rows.filter((row, position) => position !== index || row.title !== "")
    publish(withTitles(kept, titles), null)
  }
  const addPasted = (): void => {
    const titles = lines(pasted)
    if (titles.length) publish(withTitles(rows.filter((row) => row.title.trim() !== ""), titles), null)
    setPasted("")
    setPasting(false)
  }
  const drop = (event: DragEvent, index: number): void => {
    event.preventDefault()
    if (dragged !== null) move(dragged, index)
    setDragged(null)
  }

  return (
    <div className="flex min-w-0 flex-col gap-2" role="group" aria-label="Opciones" data-card-options>
      <ul ref={list} className="flex flex-col gap-1">
        {rows.map((row, index) => (
          <li
            key={row.const}
            className="group/option flex items-center gap-2"
            data-dragging={dragged === index || undefined}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => drop(event, index)}
          >
            <span
              draggable={!disabled}
              className="cursor-grab text-muted-foreground opacity-0 group-hover/option:opacity-100 group-focus-within/option:opacity-100"
              aria-hidden="true"
              onDragStart={() => setDragged(index)}
              onDragEnd={() => setDragged(null)}
            >
              <GripVertical className="size-4" />
            </span>
            <Marker marker={marker} index={index} />
            <Input
              value={row.title}
              aria-label={`Opción ${index + 1}`}
              placeholder={`Opción ${index + 1}`}
              maxLength={RESPONSE_OPTION_LENGTH}
              disabled={disabled}
              aria-invalid={repeats(rows, index) || undefined}
              autoComplete="off"
              className="h-8"
              onChange={(event) => write(index, event.target.value)}
              onKeyDown={(event) => keyDown(event, index)}
              onPaste={(event) => paste(event, index)}
            />
            <Button type="button" variant="ghost" size="sm" disabled={disabled || (rows.length === 1 && row.title === "")} onClick={() => remove(index)}>
              <X data-icon="inline-start" aria-hidden="true" />
              Quitar
            </Button>
          </li>
        ))}
      </ul>
      {repeated ? <p className="text-sm text-destructive-text" role="status" data-option-repeated>{`La opción «${tidy(repeated.title)}» está repetida`}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="ghost" size="sm" disabled={disabled || full} onClick={() => insertAfter(rows.length - 1)}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Agregar opción
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={disabled || full} aria-expanded={pasting} onClick={() => setPasting((open) => !open)}>
          <ClipboardList data-icon="inline-start" aria-hidden="true" />
          Pegar varias
        </Button>
      </div>
      {pasting ? (
        <div className="flex flex-col gap-2">
          <Textarea aria-label="Opciones, una por línea" placeholder="Escriba o pegue una opción por línea" value={pasted} rows={4} disabled={disabled} onChange={(event) => setPasted(event.target.value)} />
          <div className="flex gap-2">
            <Button type="button" size="sm" disabled={disabled} onClick={addPasted}>
              <Plus data-icon="inline-start" aria-hidden="true" />
              Agregar opciones
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setPasting(false)}>Cancelar</Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
