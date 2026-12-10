"use client"

import type { Editor } from "@tiptap/core"
import { useId, useState, type KeyboardEvent, type ReactNode } from "react"
import { commitFormula, gridTable, NUMBERING, placeSum, setCellAuto, typedFormula, writeCell } from "@/components/domain/configuration/templateGrid"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { suggestedSum } from "@silabos/shared/lib/tableFormula"

type GridFormula = { menu: ReactNode; typing: boolean; onKey: (event: KeyboardEvent) => void }

const FORMULAS = [
  { label: "SUMA", names: ["suma"] },
  { label: "1, 2, 3…", names: ["1, 2, 3", "numero", "número"] },
]

export function useGridFormula(editor: Editor | null): GridFormula {
  const id = useId()
  const [closed, setClosed] = useState<number | null>(null)
  const [marked, setMarked] = useState({ query: "", index: 0 })

  const typed = editor ? typedFormula(editor.state) : null
  const query = typed?.text.slice(1).trim().toLowerCase() ?? ""
  const items = typed ? FORMULAS.filter(({ names }) => names.some((name) => name.startsWith(query))) : []
  const open = items.length > 0 && typed !== null && typed.pos !== closed
  const index = marked.query === query ? Math.min(marked.index, items.length - 1) : 0
  if (!typed && closed !== null) setClosed(null)

  const close = (): void => setClosed(typed?.pos ?? null)
  const pick = (label: string): void => {
    if (!editor || !typed) return
    const refs = suggestedSum(gridTable(editor), typed.index)
    if (label !== "SUMA") setCellAuto(editor, NUMBERING)
    else if (refs.length > 0) placeSum(editor, typed, refs)
    else writeCell(editor, typed.pos, "=SUMA(")
    editor.commands.focus()
  }
  const onKey = (event: KeyboardEvent): void => {
    if (!editor || !typed || event.ctrlKey || event.metaKey || event.altKey) return
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0
    if (event.key === "Enter" && !open) commitFormula(editor)
    else if (!open) return
    else if (step !== 0) setMarked({ query, index: (index + step + items.length) % items.length })
    else if (event.key === "Enter") pick(items[index]!.label)
    else if (event.key === "Escape") close()
    else return
    event.preventDefault()
    event.stopPropagation()
  }

  const anchor = open ? editor!.view.nodeDOM(typed.pos) : null
  const menu = (
    <Popover open={open} onOpenChange={(next) => { if (!next) close() }}>
      <PopoverAnchor virtualRef={{ current: anchor instanceof HTMLElement ? anchor : null! }} />
      <PopoverContent align="start" className="w-36 p-1" onOpenAutoFocus={(event) => event.preventDefault()} onCloseAutoFocus={(event) => event.preventDefault()} onFocusOutside={(event) => event.preventDefault()}>
        <div role="listbox" aria-label="Fórmulas" aria-activedescendant={open ? `${id}-${index}` : undefined} data-grid-formulas>
          {items.map(({ label }, position) => (
            <div
              key={label}
              id={`${id}-${position}`}
              role="option"
              aria-selected={position === index}
              className={cn("cursor-pointer rounded-md px-2.5 py-1.5", position === index && "bg-accent text-accent-foreground")}
              onMouseEnter={() => setMarked({ query, index: position })}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(label)}
            >
              {label}
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )

  return { menu, typing: typed !== null && !open, onKey }
}
