"use client"

import type { FormEvent, ReactNode } from "react"
import { CHAT_STATES, chatStateLabel } from "@silabos/shared/lib/assistantChatState"
import type { AssistantTotals, AssistantUsageOptions } from "@/api/assistantUsage"
import { appliedFilter } from "@/components/domain/AppliedFilters"
import { FilterToolbar } from "@/components/domain/FilterToolbar"
import { SortSelect } from "@/components/domain/TableSort"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import type { TableSort } from "@/composables/useTableSort"
import { counted, formatDollars } from "@/lib/numberDisplay"
import { cn } from "@/lib/utils"
import type { UsageFilterKey, UsageFilters } from "./useUsageFilters"

type Choice = { value: string; label: string }

const FILTERS: { key: UsageFilterKey; label: string; all: string }[] = [
  { key: "period", label: "Período", all: "Todos los períodos" },
  { key: "faculty", label: "Facultad", all: "Todas las facultades" },
  { key: "career", label: "Carrera", all: "Todas las carreras" },
  { key: "state", label: "Estado", all: "Todos los estados" },
]

type UsageToolbarProps = {
  id: string
  filters: UsageFilters
  options: AssistantUsageOptions
  active: boolean
  sort: Pick<TableSort, "options" | "selected" | "choose">
  actions?: ReactNode
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onWrite: (next: Partial<UsageFilters>) => void
  onRemove: (key: UsageFilterKey) => void
  onClear: () => void
}

export function UsageToolbar({ id, filters, options, active, sort, actions, onSubmit, onWrite, onRemove, onClear }: UsageToolbarProps) {
  const named = (items: { id: string; name: string }[]): Choice[] => items.map((item) => ({ value: item.id, label: item.name }))
  const choices: Record<UsageFilterKey, Choice[]> = {
    period: options.periods.map((period) => ({ value: period.id, label: period.code })),
    faculty: named(options.faculties),
    career: named(options.careers),
    teacher: named(options.teacher ? [options.teacher] : []),
    state: CHAT_STATES.map((state) => ({ value: state, label: chatStateLabel(state) })),
  }

  return (
    <form onSubmit={onSubmit}>
      <FilterToolbar
        active={active}
        onClear={onClear}
        actions={actions}
        applied={[...FILTERS, { key: "teacher" as const, label: "Docente" }].flatMap(({ key, label }) => appliedFilter(filters[key], choices[key], () => onRemove(key), label))}
        search={
          <Field>
            <FieldLabel htmlFor={`${id}-search`} className="sr-only">
              Buscar por docente o asignatura
            </FieldLabel>
            <Input id={`${id}-search`} value={filters.q} type="search" maxLength={120} placeholder="Buscar por docente o asignatura" onChange={(event) => onWrite({ q: event.target.value })} />
          </Field>
        }
        filters={
          <>
            {FILTERS.map(({ key, label, all }) => (
              <Field key={key}>
                <FieldLabel htmlFor={`${id}-${key}`} className="sr-only">
                  {label}
                </FieldLabel>
                <Select value={filters[key]} name={key} onValueChange={(value) => onWrite({ [key]: value })}>
                  <SelectTrigger id={`${id}-${key}`}>
                    <SelectValue placeholder={all} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="all">{all}</SelectItem>
                      {choices[key].map((choice) => (
                        <SelectItem key={choice.value} value={choice.value}>
                          {choice.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            ))}
            <SortSelect sort={sort} inputId={`${id}-sort`} />
          </>
        }
      />
    </form>
  )
}

export function CostCell({ usd }: { usd: number | null }) {
  return <TableCell className={cn("text-right whitespace-nowrap tabular-nums", usd === null && "text-muted-foreground")}>{formatDollars(usd)}</TableCell>
}

export function UsageTotals({ totals, children }: { totals: AssistantTotals; children?: ReactNode }) {
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1" data-usage-totals="">
      <span className="font-medium">
        {counted(totals.questions, "pregunta", "preguntas")} en {counted(totals.chats, "chat", "chats")}
        {totals.cost_usd === null ? "" : ` · ${formatDollars(totals.cost_usd)}`}
      </span>
      {children}
    </p>
  )
}
