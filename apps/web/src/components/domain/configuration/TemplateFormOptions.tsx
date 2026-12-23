"use client"

import { GripVertical, Plus, Square, X } from "lucide-react"
import { flushSync } from "react-dom"
import { useEffect, useId, useRef, useState, type ClipboardEvent, type PointerEvent, type KeyboardEvent, type ReactNode } from "react"
import { TemplateOptionsBulkDialog } from "@/components/domain/configuration/TemplateOptionsBulkDialog"
import { quotedNames } from "@/components/domain/configuration/templateConditionSources"
import { FORM_LABEL } from "@/components/domain/configuration/templateFormLabel"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { FieldTitle } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { RESPONSE_MAX_OPTIONS, RESPONSE_OPTION_LENGTH, nextOptionKey, type ResponseOption } from "@silabos/shared/lib/responseKinds"

export type OptionMarker = "number" | "check"

type TemplateFormOptionsProps = {
  value: ResponseOption[]
  marker: OptionMarker
  disabled?: boolean
  onValueChange: (value: ResponseOption[], removed?: string) => void
  below?: (option: ResponseOption) => ReactNode
  shownWith?: (option: ResponseOption) => string[]
}

const OTHERS = ["Otro", "Ninguna de las anteriores"]

type AskedRemoval = { option: ResponseOption; names: string[] }

const tidy = (title: string): string => title.replace(/\s+/g, " ").trim()
const sameTitle = (left: string, right: string): boolean => tidy(left).toLowerCase() === tidy(right).toLowerCase()
const repeats = (rows: ResponseOption[], index: number): boolean => tidy(rows[index]!.title) !== "" && rows.findIndex((row) => sameTitle(row.title, rows[index]!.title)) < index
const clean = (rows: ResponseOption[]): ResponseOption[] =>
  rows.filter((row, index) => tidy(row.title) !== "" && !repeats(rows, index)).map((row) => ({ const: row.const, title: tidy(row.title) }))
const rowsOf = (value: ResponseOption[]): ResponseOption[] => (value.length ? value.map((row) => ({ ...row })) : [{ const: nextOptionKey([]), title: "" }])
const lines = (text: string): string[] => text.split(/\r?\n/).map(tidy).filter(Boolean)
const withTitles = (rows: ResponseOption[], titles: string[]): ResponseOption[] =>
  titles.reduce<ResponseOption[]>((next, title) => (next.length >= RESPONSE_MAX_OPTIONS ? next : [...next, { const: nextOptionKey(next), title: title.slice(0, RESPONSE_OPTION_LENGTH) }]), rows)

/** The teacher picks one from a drop-down list, so its options are numbered; several are ticked in boxes. */
function Marker({ marker, position }: { marker: OptionMarker; position: number }) {
  if (marker === "check") return <Square className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
  return <span className="min-w-5 shrink-0 text-right text-sm text-muted-foreground tabular-nums" aria-hidden="true" data-option-number>{`${position}.`}</span>
}

function RemovalText({ names }: { names: string[] }) {
  const many = names.length > 1
  return <>{`${quotedNames(names)} ${many ? "se muestran" : "se muestra"} con esta opción. ${many ? "Dejarán" : "Dejará"} de depender de ella. Puede deshacerlo con Ctrl+Z.`}</>
}

type DragSession = { from: number; over: number; startY: number; items: HTMLElement[]; tops: number[]; heights: number[]; slot: number }

export function TemplateFormOptions({ value, marker, disabled = false, onValueChange, below, shownWith }: TemplateFormOptionsProps) {
  const [rows, setRows] = useState<ResponseOption[]>(() => rowsOf(value))
  const [asked, setAsked] = useState<AskedRemoval | null>(null)
  const [asking, setAsking] = useState(false)
  const [synced, setSynced] = useState(() => JSON.stringify(value))
  const [dragging, setDragging] = useState(false)
  const [bulk, setBulk] = useState(false)
  const session = useRef<DragSession | null>(null)
  const titleId = useId()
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

  const publish = (next: ResponseOption[], focus: number | null = null, removed?: string): void => {
    setRows(next)
    focusAt.current = focus
    const cleaned = clean(next)
    if (JSON.stringify(cleaned) !== JSON.stringify(clean(rows))) {
      setSynced(JSON.stringify(cleaned))
      onValueChange(cleaned, removed)
    }
  }
  const full = rows.length >= RESPONSE_MAX_OPTIONS
  const repeated = rows.find((_, index) => repeats(rows, index))
  const write = (index: number, title: string): void => publish(rows.map((row, position) => (position === index ? { ...row, title } : row)))
  const insertAfter = (index: number): void => {
    if (full) return
    publish([...rows.slice(0, index + 1), { const: nextOptionKey(rows), title: "" }, ...rows.slice(index + 1)], index + 1)
  }
  const removeAt = (index: number, removed?: string): void => {
    const next = rows.filter((_, position) => position !== index)
    publish(next.length ? next : rowsOf([]), Math.max(0, index - 1), removed)
  }
  const remove = (index: number): void => {
    const row = rows[index]!
    const names = value.some((option) => option.const === row.const) ? (shownWith?.(row) ?? []) : []
    if (!names.length) return removeAt(index)
    setAsked({ option: { const: row.const, title: tidy(row.title) }, names })
    setAsking(true)
  }
  const confirmRemove = (): void => {
    const index = asked ? rows.findIndex((row) => row.const === asked.option.const) : -1
    setAsking(false)
    if (index >= 0) removeAt(index, rows[index]!.const)
  }
  const move = (from: number, to: number): void => {
    if (to < 0 || to >= rows.length || from === to) return
    const next = [...rows]
    const [row] = next.splice(from, 1)
    next.splice(to, 0, row!)
    publish(next, to)
  }
  const applyBulk = (titles: string[]): void => {
    const used = new Set<string>()
    const next = titles.slice(0, RESPONSE_MAX_OPTIONS).reduce<ResponseOption[]>((kept, title) => {
      const found = rows.find((row) => !used.has(row.const) && sameTitle(row.title, title))
      if (found) used.add(found.const)
      return [...kept, found ? { const: found.const, title: tidy(title) } : { const: nextOptionKey([...rows, ...kept]), title: tidy(title) }]
    }, [])
    const removed = rows.filter((row) => !used.has(row.const) && tidy(row.title) !== "")
    publish(next, null, removed.length === 1 ? removed[0]!.const : undefined)
  }
  const addNamed = (title: string): void => {
    if (full || rows.some((row) => sameTitle(row.title, title))) return
    const blank = rows.findIndex((row) => tidy(row.title) === "")
    const next = blank >= 0 ? rows.map((row, position) => (position === blank ? { ...row, title } : row)) : [...rows, { const: nextOptionKey(rows), title }]
    publish(next, null)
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
  const slide = (offsets: number[]): void => {
    const current = session.current
    if (!current) return
    current.items.forEach((item, index) => {
      if (index !== current.from) item.style.transform = offsets[index] ? `translateY(${offsets[index]}px)` : ""
    })
  }
  const dragStart = (event: PointerEvent, from: number): void => {
    const box = list.current
    if (disabled || event.button !== 0 || !box) return
    const items = [...box.querySelectorAll<HTMLElement>(":scope > [data-option-row]")]
    const tops = items.map((item) => item.offsetTop)
    const heights = items.map((item) => item.offsetHeight)
    const gap = items.length > 1 ? tops[1]! - tops[0]! - heights[0]! : 0
    event.currentTarget.setPointerCapture(event.pointerId)
    session.current = { from, over: from, startY: event.clientY, items, tops, heights, slot: heights[from]! + gap }
    items.forEach((item, index) => {
      item.style.transition = index === from ? "none" : "transform 150ms var(--motion-ease-standard, ease)"
      item.style.willChange = "transform"
    })
    items[from]!.style.zIndex = "10"
    items[from]!.classList.add("shadow-md", "bg-card", "rounded-md")
    setDragging(true)
  }
  const dragMove = (event: PointerEvent): void => {
    const current = session.current
    if (!current) return
    const { from, items, tops, heights, slot } = current
    const delta = Math.min(Math.max(event.clientY - current.startY, tops[0]! - tops[from]!), tops.at(-1)! - tops[from]!)
    items[from]!.style.transform = `translateY(${delta}px)`
    const center = tops[from]! + heights[from]! / 2 + delta
    let over = 0
    tops.forEach((top, index) => {
      if (index !== from && top + heights[index]! / 2 < center) over += 1
    })
    if (over === current.over) return
    current.over = over
    slide(tops.map((_, index) => (from < over && index > from && index <= over ? -slot : from > over && index < from && index >= over ? slot : 0)))
  }
  const dragEnd = (commit: boolean): void => {
    const current = session.current
    if (!current) return
    session.current = null
    const { from, over, items, tops } = current
    const target = commit ? tops[over]! - tops[from]! : 0
    items[from]!.style.transition = "transform 150ms var(--motion-ease-standard, ease)"
    items[from]!.style.transform = target ? `translateY(${target}px)` : ""
    window.setTimeout(() => {
      flushSync(() => {
        setDragging(false)
        if (commit && over !== from) move(from, over)
      })
      items.forEach((item) => {
        item.removeAttribute("style")
        item.classList.remove("shadow-md", "bg-card", "rounded-md")
      })
    }, 160)
  }

  return (
    <div className="flex min-w-0 flex-col gap-2" role="group" aria-labelledby={titleId} data-card-options>
      <FieldTitle id={titleId} className={FORM_LABEL}>Opciones</FieldTitle>
      <ul ref={list} className="relative flex flex-col gap-1">
        {rows.map((row, index) => {
          return (
          <li
            key={row.const}
            className="group/option relative flex flex-col gap-1"
            data-option-row={row.const}
          >
            <div className="flex items-center gap-2">
              <span
                className={cn("touch-none cursor-grab text-muted-foreground opacity-0 select-none group-hover/option:opacity-100 group-focus-within/option:opacity-100", dragging && "cursor-grabbing")}
                aria-hidden="true"
                data-option-grip
                onPointerDown={(event) => dragStart(event, index)}
                onPointerMove={dragMove}
                onPointerUp={() => dragEnd(true)}
                onPointerCancel={() => dragEnd(false)}
              >
                <GripVertical className="size-4" />
              </span>
              <Marker marker={marker} position={index + 1} />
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
              <Button type="button" variant="outline" size="sm" disabled={disabled || (rows.length === 1 && row.title === "")} onClick={() => remove(index)}>
                <X data-icon="inline-start" aria-hidden="true" />
                Quitar
              </Button>
            </div>
            {below && value.some((option) => option.const === row.const) ? below(row) : null}
          </li>
          )
        })}
      </ul>
      {repeated ? <p className="text-sm text-destructive-text" role="status" data-option-repeated>{`La opción «${tidy(repeated.title)}» está repetida`}</p> : null}
      <div className="flex flex-wrap items-center gap-x-1 gap-y-1">
        <Button type="button" variant="outline" size="sm" disabled={disabled || full} onClick={() => insertAfter(rows.length - 1)}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Agregar opción
        </Button>
        {OTHERS.filter((title) => !rows.some((row) => sameTitle(row.title, title))).map((title) => (
          <Button key={title} type="button" variant="outline" size="sm" className="text-muted-foreground" disabled={disabled || full} data-option-quick onClick={() => addNamed(title)}>
            {`Agregar «${title}»`}
          </Button>
        ))}
        <Button type="button" variant="outline" size="sm" className="text-muted-foreground" disabled={disabled} data-option-bulk onClick={() => setBulk(true)}>
          Edición masiva
        </Button>
      </div>
      <TemplateOptionsBulkDialog open={bulk} options={clean(rows)} blocked={(option) => (shownWith?.(option) ?? [])} onOpenChange={setBulk} onApply={applyBulk} />
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{`¿Quitar la opción «${asked?.option.title ?? ""}»?`}</AlertDialogTitle>
            <AlertDialogDescription>
              <RemovalText names={asked?.names ?? []} />
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={confirmRemove}>
              <X data-icon="inline-start" aria-hidden="true" />
              Quitar opción
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
