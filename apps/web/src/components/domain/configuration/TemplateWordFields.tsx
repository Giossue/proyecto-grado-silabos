"use client"

import type { FieldDefinition, FieldMenuProps } from "@superdoc-dev/template-builder"
import { FORM_ORIGIN, fieldOrigin, SYSTEM_ORIGIN } from "@/components/domain/configuration/templateWordFields"

const GROUPS = [
  { origin: FORM_ORIGIN, label: "Respuestas del formulario" },
  { origin: SYSTEM_ORIGIN, label: "Datos del sistema" },
]

const clave = (field: FieldDefinition): unknown => field.metadata?.clave ?? field.id

export function WordFieldMenu({ isVisible, position, availableFields, filteredFields, filterQuery, onSelect, onClose }: FieldMenuProps) {
  if (!isVisible) return null
  const fields = filteredFields ?? availableFields
  return (
    <div
      role="menu"
      aria-label="Insertar un campo"
      data-word-field-menu
      className="fixed z-50 flex max-h-80 w-80 flex-col overflow-y-auto rounded-md bg-popover p-1 text-sm text-popover-foreground shadow-menu ring-1 ring-surface-ring scroll-lock-offset"
      style={{ top: (position?.bottom ?? 0) + 4, left: position?.left ?? 0 }}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose()
      }}
    >
      {fields.length === 0 ? <p className="px-2 py-1.5 text-muted-foreground">{filterQuery ? `No hay campos con «${filterQuery}»` : "No hay campos para insertar"}</p> : null}
      {GROUPS.map((group) => {
        const items = fields.filter((field) => fieldOrigin(clave(field)) === group.origin)
        return items.length ? (
          <div key={group.origin} role="group" aria-label={group.label} className="flex flex-col">
            <p className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">{group.label}</p>
            {items.map((field) => (
              <button key={field.id} type="button" role="menuitem" className="rounded-sm px-2 py-1.5 text-left hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:outline-none" onMouseDown={(event) => event.preventDefault()} onClick={() => onSelect(field)}>
                {field.label}
              </button>
            ))}
          </div>
        ) : null
      })}
    </div>
  )
}
