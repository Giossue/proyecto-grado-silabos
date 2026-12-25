"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useEffect, useState, type FormEvent } from "react"
import { ApiError } from "@/api/client"
import type { CoordinationHistoryItem } from "@/api/reviews"
import { appliedFilter } from "@/components/domain/AppliedFilters"
import { FilterToolbar } from "@/components/domain/FilterToolbar"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { RefreshingList } from "@/components/domain/RefreshingList"
import { SelectionToggle } from "@/components/domain/SelectionToggle"
import { NO_APPROVED, SyllabusArchiveBar } from "@/components/domain/syllabus/SyllabusArchiveBar"
import { SyllabusHistoryTable, type HistoryEntry } from "@/components/domain/syllabus/SyllabusHistoryTable"
import { TablePagination } from "@/components/domain/TablePagination"
import { SortSelect, SortStatus } from "@/components/domain/TableSort"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useSelection } from "@/composables/useSelection"
import { NO_SORT, useServerSort, type ServerSortColumns, type ServerSortState } from "@/composables/useServerSort"
import { queryErrorMessage, sameKey } from "@/lib/queryClient"
import { paths } from "@/lib/routes"
import { queryOf, queryPage, queryText, syncFilters } from "@/lib/urlFilters"
import { coordinationHistoryQuery } from "@/queries/reviews"

type Filters = { q: string; period: string; sort: string; dir: string }

const NO_FILTERS: Filters = { q: "", period: "all", sort: "", dir: "" }

const SORT_COLUMNS = {
  period: { label: "Período", type: "date" },
  subject: { label: "Asignatura" },
  parallel: { label: "Paralelo" },
  teacher: { label: "Docente" },
} satisfies ServerSortColumns

const entryOf = (item: CoordinationHistoryItem): HistoryEntry => ({
  key: item.id,
  href: paths.coordination.review(item.revision_id),
  period: item.period,
  subject: item.subject,
  parallels: item.parallels,
  teacher: item.author,
  status: item.estado_visible,
  approvedId: item.id,
})

export default function CoordinationHistoryPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [initial] = useState(() => {
    const query = queryOf(searchParams)
    return {
      filters: { q: queryText(query.q), period: queryText(query.period) || "all", ...NO_SORT },
      page: queryPage(query.page),
    }
  })
  const [filters, setFilters] = useState<Filters>(initial.filters)
  const [applied, setApplied] = useState(initial)
  const query = useQuery({ ...coordinationHistoryQuery(applied.page, applied.filters), placeholderData: keepPreviousData })
  const data = query.data ?? null
  const selection = useSelection()
  const approved = data?.approved ?? NO_APPROVED
  const loading = query.isFetching
  const periodRejected = query.error instanceof ApiError && query.error.status === 422 && applied.filters.period !== "all"
  const error = periodRejected ? null : queryErrorMessage(query, "No se pudo cargar el historial")
  const filtersActive = filters.q !== "" || filters.period !== "all"

  if (periodRejected) {
    const reset = { ...applied.filters, period: "all" }
    setFilters(reset)
    setApplied({ page: 1, filters: reset })
  }

  useEffect(() => {
    if (query.isPlaceholderData || !query.data) return
    syncFilters(router, { q: applied.filters.q, period: applied.filters.period }, applied.page)
  }, [applied, query.data, query.isPlaceholderData, router])

  const load = (page = 1, current: Filters = filters): Promise<void> => {
    const next = { page, filters: current }
    if (sameKey(next, applied)) return query.refetch().then(() => undefined)
    setApplied(next)
    return Promise.resolve()
  }

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    void load()
  }

  const change = (next: Filters): void => {
    setFilters(next)
    void load(1, next)
  }

  const sort = useServerSort({
    columns: SORT_COLUMNS,
    value: filters,
    total: data?.syllabi.total,
    onSort: (next: ServerSortState) => change({ ...filters, ...next }),
    onChoose: (next) => setFilters((current) => ({ ...current, ...next })),
  })

  return (
    <PageFrame title="Historial" size="wide" loading={!data && !error}>
      {error ? (
        <LoadErrorState message={error} onRetry={() => void load()} />
      ) : loading && !data ? (
        <LoadingSkeleton columns={5} filters selection centered={[3]} badges={[5]} cardLines={3} />
      ) : null}
      {data ? (
        <div className="flex flex-col gap-4">
          <form onSubmit={submit}>
            <FilterToolbar
              active={filtersActive}
              onClear={() => change({ ...NO_FILTERS, sort: filters.sort, dir: filters.dir })}
              actions={approved.total > 0 || selection.active ? <SelectionToggle active={selection.active} onChange={selection.setActive} /> : null}
              applied={appliedFilter(filters.period, data.periods.map((period) => ({ value: period.id, label: period.code })), () => change({ ...filters, period: "all" }), "Período")}
              search={
                <Field>
                  <FieldLabel htmlFor="coordination-history-search" className="sr-only">
                    Buscar por asignatura
                  </FieldLabel>
                  <Input
                    id="coordination-history-search"
                    value={filters.q}
                    type="search"
                    maxLength={120}
                    placeholder="Buscar por asignatura"
                    onChange={(event) => setFilters((current) => ({ ...current, q: event.target.value }))}
                  />
                </Field>
              }
              filters={
                <>
                  <Field>
                    <FieldLabel htmlFor="coordination-history-period" className="sr-only">
                      Período
                    </FieldLabel>
                    <Select value={filters.period} name="period" onValueChange={(period) => setFilters((current) => ({ ...current, period }))}>
                      <SelectTrigger id="coordination-history-period">
                        <SelectValue placeholder="Todos los períodos" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="all">Todos los períodos</SelectItem>
                          {data.periods.map((period) => (
                            <SelectItem key={period.id} value={period.id}>
                              {period.code}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                  <SortSelect sort={sort} inputId="coordination-history-sort" />
                </>
              }
            />
          </form>
          <SyllabusArchiveBar selection={selection} approved={approved} />
          <SortStatus sort={sort} />
          <RefreshingList busy={query.isPlaceholderData}>
            <SyllabusHistoryTable
              without="career"
              entries={data.syllabi.data.map(entryOf)}
              sort={sort}
              selection={selection}
              empty={filtersActive ? "Ningún sílabo coincide con los filtros" : "No hay sílabos de períodos anteriores"}
              onOpen={(entry) => router.push(entry.href)}
            />
          </RefreshingList>
          <TablePagination meta={data.syllabi} label="Paginación del historial" onPageChange={(page) => void load(page)} />
        </div>
      ) : null}
    </PageFrame>
  )
}
