"use client"

import { FilterX } from "lucide-react"
import type { ReactNode } from "react"
import { AppliedFilters, type AppliedFilter } from "@/components/domain/AppliedFilters"
import { ColumnsMenu } from "@/components/domain/ColumnsMenu"
import { MobileFilterSheet } from "@/components/domain/MobileFilterSheet"
import { SortSelect } from "@/components/domain/TableSort"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import type { TableSort } from "@/composables/useTableSort"
import { searchWidthClass } from "@/lib/searchWidth"

type ClientFilterBarProps = {
  inputId: string
  placeholder: string
  label: string
  filter: {
    search: string
    setSearch: (value: string) => void
    active: boolean
    clear: () => void
    values?: Record<string, string>
  }
  filters?: ReactNode
  applied?: AppliedFilter[]
  sort?: Pick<TableSort, "options" | "selected" | "choose">
  sortInputId?: string
  actions?: ReactNode
}

export function ClientFilterBar({ inputId, placeholder, label, filter, filters, applied = [], sort, sortInputId, actions }: ClientFilterBarProps) {
  return (
    <FieldGroup data-tour="filters" className="gap-3 lg:flex-row lg:flex-wrap lg:items-end [&_[data-slot=select-trigger]]:bg-card [&_input]:bg-card">
      <div className={searchWidthClass}>
        <Field>
          <FieldLabel htmlFor={inputId} className="sr-only">
            {label}
          </FieldLabel>
          <Input id={inputId} type="search" value={filter.search} placeholder={placeholder} onChange={(event) => filter.setSearch(event.target.value)} />
        </Field>
      </div>
      {filters || sort ? (
        <MobileFilterSheet desktop={Boolean(filters) || filter.active} count={filter.values === undefined ? undefined : Object.values(filter.values).filter((value) => value !== "all" && value !== "").length}>
          {sort ? <SortSelect sort={sort} inputId={sortInputId ?? `${inputId}-sort`} /> : null}
          {filters}
          {filter.active && applied.length === 0 ? (
            <Button type="button" variant="outline" onClick={() => filter.clear()}>
              <FilterX data-icon="inline-start" aria-hidden="true" />
              Quitar filtros
            </Button>
          ) : null}
        </MobileFilterSheet>
      ) : null}
      {actions}
      <ColumnsMenu className="lg:ml-auto" />
      <AppliedFilters filters={applied} onClear={filter.clear} />
    </FieldGroup>
  )
}
