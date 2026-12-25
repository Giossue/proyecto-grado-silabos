"use client"

import { FilterX } from "lucide-react"
import { useEffect, useRef, type ReactNode } from "react"
import { AppliedFilters, type AppliedFilter } from "@/components/domain/AppliedFilters"
import { ColumnsMenu } from "@/components/domain/ColumnsMenu"
import { MobileFilterSheet } from "@/components/domain/MobileFilterSheet"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"
import { searchWidthClass } from "@/lib/searchWidth"

type FilterToolbarProps = {
  delay?: number
  active: boolean
  onClear: () => void
  search?: ReactNode
  filters?: ReactNode
  /** Ordenar por, que solo se usa en celular. Sin `filters`, «Filtros» no sale en pantalla ancha: abriría vacío. Sin ninguno de los dos no hay botón. */
  sort?: ReactNode
  applied?: AppliedFilter[]
  actions?: ReactNode
}

const formFor = (target: EventTarget | null): HTMLFormElement | null => (target instanceof HTMLElement ? target.closest("form") : null)

export function FilterToolbar({ delay = 400, active, onClear, search, filters, sort, applied = [], actions }: FilterToolbarProps) {
  const root = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const cancel = (): void => {
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = null
  }

  useEffect(() => {
    const node = root.current
    if (node === null) return
    const stop = (): void => {
      if (timer.current !== null) clearTimeout(timer.current)
      timer.current = null
    }
    const submit = (target: EventTarget | null): void => {
      stop()
      formFor(target)?.requestSubmit()
    }
    const onInput = (event: Event): void => {
      stop()
      const target = event.target
      timer.current = setTimeout(() => submit(target), delay)
    }
    const onChange = (event: Event): void => {
      const target = event.target
      if (target instanceof HTMLInputElement && !["checkbox", "radio"].includes(target.type)) return
      submit(target)
    }
    node.addEventListener("input", onInput)
    node.addEventListener("change", onChange)

    return () => {
      node.removeEventListener("input", onInput)
      node.removeEventListener("change", onChange)
      stop()
    }
  }, [delay])

  const clear = (): void => {
    cancel()
    onClear()
  }

  return (
    <FieldGroup ref={root} data-tour="filters" className="gap-3 lg:flex-row lg:flex-wrap lg:items-end [&_[data-slot=select-trigger]]:bg-card [&_input]:bg-card">
      {search ? <div className={searchWidthClass}>{search}</div> : null}
      {filters || sort ? (
        <MobileFilterSheet desktop={Boolean(filters)}>
          {sort}
          {filters}
          {active && applied.length === 0 ? (
            <Button type="button" variant="outline" onClick={clear}>
              <FilterX aria-hidden="true" />
              Quitar filtros
            </Button>
          ) : null}
        </MobileFilterSheet>
      ) : null}
      {actions}
      <ColumnsMenu className="lg:ml-auto" />
      <AppliedFilters filters={applied} onClear={clear} />
      <Button type="submit" className="sr-only" tabIndex={-1}>
        Buscar
      </Button>
    </FieldGroup>
  )
}
