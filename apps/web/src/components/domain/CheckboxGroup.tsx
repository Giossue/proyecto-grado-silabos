"use client"

import { useId, type ReactNode } from "react"
import { Checkbox } from "@/components/ui/checkbox"

export type CheckboxGroupItem = { id: string; label: ReactNode }

type CheckboxGroupProps = {
  title: string
  items: readonly CheckboxGroupItem[]
  selected: readonly string[]
  onChange: (selected: string[]) => void
  disabled?: boolean
  allLabel?: string
  showAll?: boolean
  showTitle?: boolean
}

export function CheckRow({ checked, disabled, children, onCheckedChange }: { checked: boolean; disabled?: boolean; children: ReactNode; onCheckedChange: (checked: boolean) => void }) {
  const id = useId()
  return (
    <div className="flex min-w-0 items-start gap-2 text-sm">
      <Checkbox id={id} className="mt-0.5" checked={checked} disabled={disabled} onCheckedChange={(value) => onCheckedChange(value === true)} />
      <label htmlFor={id} className="min-w-0 cursor-pointer break-words">
        {children}
      </label>
    </div>
  )
}

export function CheckboxGroup({ title, items, selected, onChange, disabled = false, allLabel = "Todos", showAll = items.length > 1, showTitle = true }: CheckboxGroupProps) {
  const id = useId()
  const ids = items.map((item) => item.id)
  const count = ids.filter((item) => selected.includes(item)).length
  const toggle = (itemIds: readonly string[], value: boolean): void => onChange(value ? [...new Set([...selected, ...itemIds])] : selected.filter((item) => !itemIds.includes(item)))

  return (
    <div role="group" aria-labelledby={showTitle ? `${id}-title` : undefined} aria-label={showTitle ? undefined : title} className="flex flex-col gap-2 rounded-md border bg-card p-3">
      {showTitle ? (
        <div className="flex min-h-7 items-center justify-between gap-2">
          <span id={`${id}-title`} className="text-sm font-medium">
            {title}
          </span>
          {showAll ? (
            <div className="flex items-center gap-2 text-sm">
              <Checkbox id={`${id}-all`} checked={count === ids.length ? true : count > 0 ? "indeterminate" : false} disabled={disabled} onCheckedChange={(value) => toggle(ids, value === true)} />
              <label htmlFor={`${id}-all`} className="cursor-pointer">
                {allLabel}
              </label>
            </div>
          ) : null}
        </div>
      ) : null}
      {items.map((item) => (
        <CheckRow key={item.id} checked={selected.includes(item.id)} disabled={disabled} onCheckedChange={(value) => toggle([item.id], value)}>
          {item.label}
        </CheckRow>
      ))}
    </div>
  )
}
