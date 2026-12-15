"use client"

import { Circle, GripVertical, Plus, Square, X } from "lucide-react"
import { useEffect, useId, useLayoutEffect, useRef, useState, type ClipboardEvent, type PointerEvent, type KeyboardEvent, type ReactNode } from "react"
import { quotedNames } from "@/components/domain/configuration/templateConditionSources"
import { FORM_LABEL } from "@/components/domain/configuration/templateFormLabel"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { FieldTitle } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { RESPONSE_MAX_OPTIONS, RESPONSE_OPTION_LENGTH, nextOptionKey, type ResponseOption } from "@silabos/shared/lib/responseKinds"

export type OptionMarker = "radio" | "check"

type TemplateFormOptionsProps = {
  value: ResponseOption[]
  marker: OptionMarker
  disabled?: boolean
  onValueChange: (value: ResponseOption[], removed?: string) => void
  below?: (option: ResponseOption) => ReactNode
  shownWith?: (option: ResponseOption) => string[]
}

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

function Marker({ marker }: { marker: OptionMarker }) {
  const Icon = marker === "check" ? Square : Circle
  return <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
}

function RemovalText({ names }: { names: string[] }) {
  const many = names.length > 1
  return <>{`${quotedNames(names)} ${many ? "se muestran" : "se muestra"} con esta opción. ${many ? "Dejarán" : "Dejará"} de depender de ella. Puede deshacerlo con Ctrl+Z.`}</>
}

const withMoved = (rows: ResponseOption[], from: number, to: number): ResponseOption[] => {
  const next = [...rows]
  const [row] = next.splice(from, 1)
  next.splice(to, 0, row!)
  return next
}

export function TemplateFormOptions({ value, marker, disabled = false, onValueChange, below, shownWith }: TemplateFormOptionsProps) {
  const [rows, setRows] = useState<ResponseOption[]>(() => rowsOf(value))
  const [asked, setAsked] = useState<AskedRemoval | null>(null)
  const [asking, setAsking] = useState(false)
  const [synced, setSynced] = useState(() => JSON.stringify(value))
  const [drag, setDrag] = useState<{ id: string; y: number; over: number } | null>(null)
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
  const from = drag ? rows.findIndex((row) => row.const === drag.id) : -1
  const shown = drag && from >= 0 ? withMoved(rows, from, drag.over) : rows
  const dragMove = (event: PointerEvent, id: string): void => {
    const box = list.current
    if (!box) return
    const y = event.clientY - box.getBoundingClientRect().top
    const others = [...box.querySelectorAll<HTMLElement>("[data-option-row]")].filter((item) => item.dataset.optionRow !== id)
    const over = others.filter((item) => item.offsetTop + item.offsetHeight / 2 < y).length
    setDrag({ id, y, over })
  }
  const dragEnd = (commit: boolean): void => {
    if (commit && drag && from >= 0 && drag.over !== from) move(from, drag.over)
    setDrag(null)
  }
  useLayoutEffect(() => {
    if (!drag || !list.current) return
    const item = list.current.querySelector<HTMLElement>(`[data-option-row="${CSS.escape(drag.id)}"]`)
    if (!item) return
    item.style.transform = `translateY(${drag.y - (item.offsetTop + item.offsetHeight / 2)}px)`
    return () => {
      item.style.transform = ""
    }
  }, [drag])

  return (
    <div className="flex min-w-0 flex-col gap-2" role="group" aria-labelledby={titleId} data-card-options>
      <FieldTitle id={titleId} className={FORM_LABEL}>Opciones</FieldTitle>
      <ul ref={list} className="relative flex flex-col gap-1">
        {shown.map((row) => {
          const index = rows.indexOf(row)
          return (
          <li
            key={row.const}
            className={cn("group/option relative flex flex-col gap-1", drag?.id === row.const && "z-10 rounded-md bg-card shadow-md")}
            data-option-row={row.const}
            data-dragging={drag?.id === row.const || undefined}
          >
            <div className="flex items-center gap-2">
              <span
                className={cn("touch-none cursor-grab text-muted-foreground opacity-0 select-none group-hover/option:opacity-100 group-focus-within/option:opacity-100", drag && "cursor-grabbing opacity-100")}
                aria-hidden="true"
                data-option-grip
                onPointerDown={(event) => {
                  if (disabled || event.button !== 0) return
                  event.currentTarget.setPointerCapture(event.pointerId)
                  dragMove(event, row.const)
                }}
                onPointerMove={(event) => drag?.id === row.const && dragMove(event, row.const)}
                onPointerUp={() => dragEnd(true)}
                onPointerCancel={() => dragEnd(false)}
              >
                <GripVertical className="size-4" />
              </span>
              <Marker marker={marker} />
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
            </div>
            {below && value.some((option) => option.const === row.const) ? below(row) : null}
          </li>
          )
        })}
      </ul>
      {repeated ? <p className="text-sm text-destructive-text" role="status" data-option-repeated>{`La opción «${tidy(repeated.title)}» está repetida`}</p> : null}
      <Button type="button" variant="ghost" size="sm" className="self-start" disabled={disabled || full} onClick={() => insertAfter(rows.length - 1)}>
        <Plus data-icon="inline-start" aria-hidden="true" />
        Agregar opción
      </Button>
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
            <AlertDialogAction onClick={confirmRemove}>
              <X data-icon="inline-start" aria-hidden="true" />
              Quitar opción
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
