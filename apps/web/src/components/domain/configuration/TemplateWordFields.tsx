"use client"

import { Trash2 } from "lucide-react"
import type { FieldDefinition, FieldListProps, FieldMenuProps } from "@superdoc-dev/template-builder"
import { FORM_ORIGIN, fieldOrigin, SYSTEM_ORIGIN, tagClave } from "@/components/domain/configuration/templateWordFields"
import { Button } from "@/components/ui/button"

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
      className="fixed z-50 flex max-h-80 w-80 flex-col overflow-y-auto rounded-md bg-popover p-1 text-sm text-popover-foreground shadow-menu ring-1 ring-surface-ring"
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

export function WordFieldList({ fields, onSelect, onDelete, selectedFieldId }: FieldListProps) {
  return (
    <aside aria-label="Campos en el documento" data-word-field-list className="flex h-full w-full min-w-0 flex-col gap-2 overflow-y-auto border-l bg-card p-3 text-sm">
      <p className="font-medium">Campos en el documento</p>
      {fields.length === 0 ? <p className="text-muted-foreground">Todavía no hay campos. Escriba «{"{{"}» en la hoja para agregar uno.</p> : null}
      <ul className="flex flex-col gap-1">
        {fields.map((field, index) => {
          const origin = fieldOrigin(tagClave(field.tag))
          return (
            <li key={`${field.id}-${index}`} className={`flex flex-col items-start gap-1 rounded-md px-2 py-1.5 ${selectedFieldId === field.id ? "bg-accent" : ""}`}>
              <button type="button" className="w-full min-w-0 text-left" onClick={() => onSelect(field)}>
                <span className="block break-words">{field.alias}</span>
                <span className="block text-xs text-muted-foreground">{origin === SYSTEM_ORIGIN ? "Dato del sistema" : origin === FORM_ORIGIN ? "Respuesta del formulario" : "Campo"}</span>
              </button>
              <Button type="button" variant="ghost" size="sm" className="-ml-2" aria-label={`Quitar «${field.alias}»`} onClick={() => onDelete(field.id)}>
                <Trash2 data-icon="inline-start" aria-hidden="true" />
                Quitar
              </Button>
            </li>
          )
        })}
      </ul>
    </aside>
  )
}
