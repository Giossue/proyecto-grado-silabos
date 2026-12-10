"use client"

import type { FieldDefinition, FieldMenuProps } from "@superdoc-dev/template-builder"
import { useEffect, useEffectEvent, useRef, useState } from "react"
import { FORM_ORIGIN, fieldOrigin, SYSTEM_ORIGIN } from "@/components/domain/configuration/templateWordFields"
import { cn } from "@/lib/utils"

const GROUPS = [
  { origin: FORM_ORIGIN, label: "Respuestas del formulario" },
  { origin: SYSTEM_ORIGIN, label: "Datos del sistema" },
]
const STEPS: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 }
const CURSOR_KEYS = new Set(["ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"])

const clave = (field: FieldDefinition): unknown => field.metadata?.clave ?? field.id

type OpenMenuProps = Pick<FieldMenuProps, "position" | "onSelect" | "onClose"> & { fields: FieldDefinition[]; query: string }

function OpenMenu({ position, fields, query, onSelect, onClose }: OpenMenuProps) {
  const menu = useRef<HTMLDivElement>(null)
  const [marked, setMarked] = useState({ query, index: 0 })
  const groups = GROUPS.map((group) => ({ ...group, fields: fields.filter((field) => fieldOrigin(clave(field)) === group.origin) })).filter((group) => group.fields.length > 0)
  const ordered = groups.flatMap((group) => group.fields)
  const index = marked.query === query ? Math.min(marked.index, Math.max(0, ordered.length - 1)) : 0
  const active = ordered[index]

  const keyDown = useEffectEvent((event: KeyboardEvent): void => {
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return
    if (CURSOR_KEYS.has(event.key)) {
      onClose()
      return
    }
    const step = STEPS[event.key]
    if (step === undefined && event.key !== "Enter" && event.key !== "Tab" && event.key !== "Escape") return
    event.preventDefault()
    event.stopImmediatePropagation()
    if (step !== undefined) {
      if (ordered.length) setMarked({ query, index: (index + step + ordered.length) % ordered.length })
    } else if (event.key !== "Escape" && active) {
      onSelect(active)
    } else {
      onClose()
    }
  })
  const pointerDown = useEffectEvent((event: PointerEvent): void => {
    if (!(event.target instanceof Node && menu.current?.contains(event.target))) onClose()
  })

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => keyDown(event)
    const onPointer = (event: PointerEvent): void => pointerDown(event)
    window.addEventListener("keydown", onKey, true)
    window.addEventListener("pointerdown", onPointer, true)
    return () => {
      window.removeEventListener("keydown", onKey, true)
      window.removeEventListener("pointerdown", onPointer, true)
    }
  }, [])

  useEffect(() => {
    menu.current?.querySelector("[data-active]")?.scrollIntoView?.({ block: "nearest" })
  }, [active?.id])

  return (
    <div
      ref={menu}
      role="menu"
      aria-label="Insertar un campo"
      data-word-field-menu
      className="fixed z-50 flex max-h-80 w-80 flex-col overflow-y-auto rounded-md bg-popover p-1 text-sm text-popover-foreground shadow-menu ring-1 ring-surface-ring scroll-lock-offset"
      style={{ top: (position?.bottom ?? 0) + 4, left: position?.left ?? 0 }}
    >
      {ordered.length === 0 ? <p className="px-2 py-1.5 text-muted-foreground">{query ? `No hay campos con «${query}»` : "No hay campos para insertar"}</p> : null}
      {groups.map((group) => (
        <div key={group.origin} role="group" aria-label={group.label} className="flex flex-col">
          <p className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">{group.label}</p>
          {group.fields.map((field) => (
            <button
              key={field.id}
              type="button"
              role="menuitem"
              data-active={field.id === active?.id || undefined}
              className={cn("rounded-sm px-2 py-1.5 text-left", field.id === active?.id && "bg-accent text-accent-foreground")}
              onMouseDown={(event) => event.preventDefault()}
              onMouseMove={() => {
                if (field.id !== active?.id) setMarked({ query, index: ordered.indexOf(field) })
              }}
              onClick={() => onSelect(field)}
            >
              {field.label}
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}

export function WordFieldMenu({ isVisible, position, availableFields, filteredFields, filterQuery, onSelect, onClose }: FieldMenuProps) {
  if (!isVisible) return null
  return <OpenMenu position={position} fields={filteredFields ?? availableFields} query={filterQuery ?? ""} onSelect={onSelect} onClose={onClose} />
}
