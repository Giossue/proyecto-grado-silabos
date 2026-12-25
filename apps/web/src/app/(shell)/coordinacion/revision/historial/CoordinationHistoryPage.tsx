"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useEffect, useState, type FormEvent } from "react"
import { ApiError } from "@/api/client"
import type { CoordinationHistoryItem } from "@/api/reviews"
import { FilterToolbar } from "@/components/domain/FilterToolbar"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { RefreshingList } from "@/components/domain/RefreshingList"
import { SelectionToggle } from "@/components/domain/SelectionToggle"
import { HistoryPeriodFrame, HistoryPeriods } from "@/components/domain/syllabus/HistoryPeriods"
import { NO_APPROVED, SyllabusArchiveBar } from "@/components/domain/syllabus/SyllabusArchiveBar"
import { SyllabusHistoryTable, type HistoryEntry } from "@/components/domain/syllabus/SyllabusHistoryTable"
import { TablePagination } from "@/components/domain/TablePagination"
import { SortSelect, SortStatus } from "@/components/domain/TableSort"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { useSelection } from "@/composables/useSelection"
import { NO_SORT, useServerSort, type ServerSortColumns, type ServerSortState } from "@/composables/useServerSort"
import { queryErrorMessage, sameKey } from "@/lib/queryClient"
import { paths } from "@/lib/routes"
import { queryOf, queryPage, queryText, syncFilters } from "@/lib/urlFilters"
import { coordinationHistoryQuery } from "@/queries/reviews"

type Filters = { q: string; period: string; sort: string; dir: string }

const NO_FILTERS: Filters = { q: "", period: "all", sort: "", dir: "" }

const SORT_COLUMNS = {
  subject: { label: "Asignatura" },
  parallel: { label: "Paralelo" },
  teacher: { label: "Docente" },
} satisfies ServerSortColumns

const entryOf = (item: CoordinationHistoryItem): HistoryEntry => ({
  key: item.id,
  href: paths.coordination.review(item.revision_id),
  subject: item.subject,
  parallels: item.parallels,
  teacher: item.author,
  status: item.estado_visible,
  approvedId: item.id,
})

export default function CoordinationHistoryPage() {
  const period = useSearchParams().get("period")

  return period ? <PeriodSyllabi key={period} period={period} /> : <Periods />
}

function Periods() {
  const query = useQuery(coordinationHistoryQuery(1, NO_FILTERS))

  return <HistoryPeriods path={paths.coordination.periodHistory} periods={query.data?.periods ?? null} error={queryErrorMessage(query, "No se pudo cargar el historial")} onRetry={() => void query.refetch()} />
}

function PeriodSyllabi({ period }: { period: string }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [initial] = useState(() => {
    const query = queryOf(searchParams)
    return {
      filters: { q: queryText(query.q), period, ...NO_SORT },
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
  const periodRejected = query.error instanceof ApiError && query.error.status === 422
  const error = periodRejected ? null : queryErrorMessage(query, "No se pudo cargar el historial")
  const filtersActive = filters.q !== ""
  const code = data?.periods.find(({ id }) => id === period)?.code

  useEffect(() => {
    if (periodRejected) router.replace(paths.coordination.periodHistory)
  }, [periodRejected, router])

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
    <HistoryPeriodFrame title={code ? `Período académico ${code}` : null} back={{ href: paths.coordination.periodHistory, label: "Volver a los períodos académicos" }} loading={!data && !error}>
      {error ? (
        <LoadErrorState message={error} onRetry={() => void load()} />
      ) : loading && !data ? (
        <LoadingSkeleton columns={4} filters="mobile" selection centered={[2]} badges={[4]} cardLines={3} />
      ) : null}
      {data ? (
        <div className="flex flex-col gap-4">
          <form onSubmit={submit}>
            <FilterToolbar
              active={filtersActive}
              onClear={() => change({ ...filters, q: "" })}
              actions={approved.total > 0 || selection.active ? <SelectionToggle active={selection.active} onChange={selection.setActive} /> : null}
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
              sort={<SortSelect sort={sort} inputId="coordination-history-sort" />}
            />
          </form>
          <SyllabusArchiveBar selection={selection} approved={approved} />
          <SortStatus sort={sort} />
          <RefreshingList busy={query.isPlaceholderData}>
            <SyllabusHistoryTable
              without={["career"]}
              entries={data.syllabi.data.map(entryOf)}
              sort={sort}
              selection={selection}
              empty={filtersActive ? "Ningún sílabo coincide con la búsqueda" : "No hay sílabos en este período"}
              onOpen={(entry) => router.push(entry.href)}
            />
          </RefreshingList>
          <TablePagination meta={data.syllabi} label="Paginación del historial" onPageChange={(page) => void load(page)} />
        </div>
      ) : null}
    </HistoryPeriodFrame>
  )
}
