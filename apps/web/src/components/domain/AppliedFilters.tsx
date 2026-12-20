"use client"

import { FilterX, X } from "lucide-react"
import { Button } from "@/components/ui/button"

export type AppliedFilter = { label: string; onRemove: () => void }

type FilterOption = { value: string; label: string }

/** `group` es el nombre del filtro («Estado»); la etiqueta sale «Estado: Aprobado», para que se sepa de qué filtro es. Se omite si la opción ya lo dice («Ciclo 3»). */
export const appliedFilter = (value: string | undefined, options: readonly FilterOption[], onRemove: () => void, group?: string): AppliedFilter[] => {
  const chosen = options.find((option) => option.value === value)
  return chosen ? [{ label: group ? `${group}: ${chosen.label}` : chosen.label, onRemove }] : []
}

export function AppliedFilters({ filters, onClear }: { filters: AppliedFilter[]; onClear: () => void }) {
  if (filters.length === 0) return null

  return (
    <div role="group" aria-label="Filtros aplicados" className="flex w-full flex-wrap items-center gap-2">
      {filters.map((filter) => (
        <Button key={filter.label} type="button" variant="secondary" size="sm" className="text-sm" aria-label={`Quitar filtro ${filter.label}`} onClick={filter.onRemove}>
          {filter.label}
          <X data-icon="inline-end" aria-hidden="true" />
        </Button>
      ))}
      <Button type="button" variant="ghost" size="sm" className="text-sm" onClick={onClear}>
        <FilterX data-icon="inline-start" aria-hidden="true" />
        Quitar filtros
      </Button>
    </div>
  )
}
