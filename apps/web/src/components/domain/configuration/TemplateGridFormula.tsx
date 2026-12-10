"use client"

import type { Editor } from "@tiptap/core"
import { cellAround } from "@tiptap/pm/tables"
import { useId, useState, type KeyboardEvent, type ReactNode } from "react"
import { cellAuto, chosenCells, formulaLabel, FORMULAS, setCellAuto, typedFormula, type CellAuto } from "@/components/domain/configuration/templateGrid"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

type GridFormula = { menu: ReactNode; onKey: (event: KeyboardEvent) => void; onPress: (target: EventTarget) => void }

const plain = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
const found = (formula: CellAuto, query: string): boolean => plain(formulaLabel(formula)).includes(plain(query)) || (formula.kind === "numero" && "numero".startsWith(plain(query)))

export function useGridFormula(editor: Editor | null): GridFormula {
  const id = useId()
  const [pressed, setPressed] = useState<number | null>(null)
  const [closed, setClosed] = useState<string | null>(null)
  const [marked, setMarked] = useState({ query: "", index: 0 })

  const typed = editor ? typedFormula(editor.state) : null
  const cell = editor ? chosenCells(editor.state)[0] : undefined
  const chip = cell && cell.pos === pressed && cellAuto(cell.node) ? cell : null
  const query = typed?.query ?? ""
  const key = typed ? `${typed.pos}` : null
  const items = typed || chip ? FORMULAS.filter((formula) => found(formula, query)) : []
  const open = items.length > 0 && (chip !== null || (key !== null && key !== closed))
  const index = marked.query === query ? Math.min(marked.index, items.length - 1) : 0
  if (key === null && closed !== null) setClosed(null)

  const close = (): void => {
    setPressed(null)
    setClosed(key)
  }
  const pick = (formula: CellAuto): void => {
    close()
    setCellAuto(editor!, formula)
    editor!.commands.focus()
  }
  const onKey = (event: KeyboardEvent): void => {
    if (!open || event.ctrlKey || event.metaKey || event.altKey) return
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0
    if (step !== 0) setMarked({ query, index: (index + step + items.length) % items.length })
    else if (event.key === "Enter") pick(items[index]!)
    else if (event.key === "Escape") close()
    else return
    event.preventDefault()
    event.stopPropagation()
  }
  const onPress = (target: EventTarget): void => {
    const element = target instanceof Element ? target.closest("[data-auto]") : null
    const $cell = element && editor?.isEditable ? cellAround(editor.state.doc.resolve(editor.view.posAtDOM(element, 0))) : null
    setPressed($cell ? $cell.pos : null)
  }

  const anchor = open ? editor!.view.nodeDOM(chip?.pos ?? typed!.pos) : null
  const menu = (
    <Popover open={open} onOpenChange={(next) => { if (!next) close() }}>
      <PopoverAnchor virtualRef={{ current: anchor instanceof HTMLElement ? anchor : null! }} />
      <PopoverContent align="start" className="w-44 p-1" onOpenAutoFocus={(event) => event.preventDefault()} onCloseAutoFocus={(event) => event.preventDefault()} onFocusOutside={(event) => event.preventDefault()}>
        <div role="listbox" aria-label="Fórmulas" aria-activedescendant={open ? `${id}-${index}` : undefined} data-grid-formulas>
          {items.map((formula, position) => (
            <div
              key={formulaLabel(formula)}
              id={`${id}-${position}`}
              role="option"
              aria-selected={position === index}
              className={cn("cursor-pointer rounded-md px-2.5 py-1.5", position === index && "bg-accent text-accent-foreground")}
              onMouseEnter={() => setMarked({ query, index: position })}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(formula)}
            >
              {formulaLabel(formula)}
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )

  return { menu, onKey, onPress }
}
