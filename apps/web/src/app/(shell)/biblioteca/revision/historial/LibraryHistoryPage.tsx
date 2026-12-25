"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useEffect, useState, type FormEvent } from "react"
import { appliedFilter } from "@/components/domain/AppliedFilters"
import { ApiError } from "@/api/client"
import type { LibraryReviewItem } from "@/api/library"
import { FilterToolbar } from "@/components/domain/FilterToolbar"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { SelectionToggle } from "@/components/domain/SelectionToggle"
import { HistoryPeriodFrame, HistoryPeriods } from "@/components/domain/syllabus/HistoryPeriods"
import { NO_APPROVED, SyllabusArchiveBar } from "@/components/domain/syllabus/SyllabusArchiveBar"
import { SyllabusHistoryTable, type HistoryEntry } from "@/components/domain/syllabus/SyllabusHistoryTable"
import { RefreshingList } from "@/components/domain/RefreshingList"
import { TablePagination } from "@/components/domain/TablePagination"
import { SortSelect, SortStatus } from "@/components/domain/TableSort"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useSelection } from "@/composables/useSelection"
import { NO_SORT, useServerSort, type ServerSortColumns, type ServerSortState } from "@/composables/useServerSort"
import { queryErrorMessage, sameKey } from "@/lib/queryClient"
import { libraryHistoryQuery } from "@/queries/library"
import { rememberLibraryFaculty, savedLibraryFaculty } from "@/lib/libraryFaculty"
import { paths } from "@/lib/routes"
import { queryOf, queryPage, queryText, syncFilters } from "@/lib/urlFilters"

type Filters = { q: string; faculty: string; period: string; who: string; sort: string; dir: string }

const WHO_OPTIONS = [{ value: "mine", label: "Solo mis revisiones" }]

const NO_FILTERS: Filters = { q: "", faculty: "all", period: "all", who: "all", sort: "", dir: "" }

const SORT_COLUMNS = {
  subject: { label: "Asignatura" },
  parallel: { label: "Paralelo" },
  career: { label: "Carrera" },
  teacher: { label: "Docente" },
  state: { label: "Estado" },
} satisfies ServerSortColumns

const entryOf = (item: LibraryReviewItem): HistoryEntry => ({
  key: item.revision_id,
  href: paths.library.review(item.revision_id),
  subject: item.subject,
  parallels: item.parallels,
  career: item.career,
  teacher: item.sent_by,
  status: item.estado_visible,
  approvedId: item.syllabus_state === "aprobado" ? item.syllabus_id : null,
})

export default function LibraryHistoryPage() {
  const period = useSearchParams().get("period")

  return period ? <PeriodSyllabi key={period} period={period} /> : <Periods />
}

function Periods() {
  const query = useQuery(libraryHistoryQuery(1, NO_FILTERS))

  return <HistoryPeriods path={paths.library.history} periods={query.data?.periods ?? null} error={queryErrorMessage(query, "No se pudo cargar el historial de biblioteca")} onRetry={() => void query.refetch()} />
}

function PeriodSyllabi({ period }: { period: string }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [initial] = useState(() => {
    const query = queryOf(searchParams)
    return {
      filters: {
        q: queryText(query.q),
        faculty: queryText(query.faculty) || savedLibraryFaculty() || "all",
        period,
        who: query.mine === "1" ? "mine" : "all",
        ...NO_SORT,
      },
      page: queryPage(query.page),
    }
  })
  const [filters, setFilters] = useState<Filters>(initial.filters)
  const [applied, setApplied] = useState(initial)
  const query = useQuery({ ...libraryHistoryQuery(applied.page, applied.filters), placeholderData: keepPreviousData })
  const data = query.data ?? null
  const selection = useSelection()
  const approved = data?.approved ?? NO_APPROVED
  const loading = query.isFetching
  const rejected = query.error instanceof ApiError && query.error.status === 422 ? query.error : null
  const facultyRejected = rejected !== null && applied.filters.faculty !== "all"
  const periodRejected = rejected !== null && !facultyRejected
  const error = rejected !== null ? null : queryErrorMessage(query, "No se pudo cargar el historial de biblioteca")
  const filtersActive = filters.q !== "" || filters.faculty !== "all" || filters.who !== "all"

  if (facultyRejected) {
    const reset = { ...applied.filters, faculty: "all" }
    setFilters(reset)
    setApplied({ page: applied.page, filters: reset })
  }

  useEffect(() => {
    if (periodRejected) router.replace(paths.library.history)
  }, [periodRejected, router])

  useEffect(() => {
    if (query.isPlaceholderData || !query.data) return
    const current = applied.filters
    rememberLibraryFaculty(current.faculty)
    syncFilters(router, { q: current.q, faculty: current.faculty, period: current.period, mine: current.who === "mine" ? "1" : "" }, applied.page)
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

  const clearFilters = (): void => {
    const cleared = { ...NO_FILTERS, period, sort: filters.sort, dir: filters.dir }
    setFilters(cleared)
    void load(1, cleared)
  }

  const removeFilter = (key: keyof Filters): void => {
    const next = { ...filters, [key]: "all" }
    setFilters(next)
    void load(1, next)
  }

  const applySort = (next: ServerSortState): void => {
    const current = { ...filters, ...next }
    setFilters(current)
    void load(1, current)
  }

  const sort = useServerSort({
    columns: SORT_COLUMNS,
    value: filters,
    total: data?.reviews.total,
    onSort: applySort,
    onChoose: (next) => setFilters((current) => ({ ...current, ...next })),
  })

  return (
    <HistoryPeriodFrame path={paths.library.history} code={data?.periods.find(({ id }) => id === period)?.code ?? null} loading={!data && !error}>
      {error ? (
        <LoadErrorState message={error} onRetry={() => void load()} />
      ) : loading && !data ? (
        <LoadingSkeleton columns={5} filters selection centered={[2]} badges={[5]} cardLines={3} />
      ) : null}
      {data ? (
        <div className="flex flex-col gap-4">
          <form onSubmit={submit}>
            <FilterToolbar
              active={filtersActive}
              onClear={clearFilters}
              actions={approved.total > 0 || selection.active ? <SelectionToggle active={selection.active} onChange={selection.setActive} /> : null}
              applied={[
                ...appliedFilter(filters.who, WHO_OPTIONS, () => removeFilter("who"), "Revisados por"),
                ...appliedFilter(filters.faculty, (data.faculties ?? []).map((faculty) => ({ value: faculty.id, label: faculty.name })), () => removeFilter("faculty"), "Facultad"),
              ]}
              search={
                <Field>
                  <FieldLabel htmlFor="library-history-search" className="sr-only">
                    Buscar por asignatura, carrera o docente
                  </FieldLabel>
                  <Input
                    id="library-history-search"
                    value={filters.q}
                    type="search"
                    maxLength={120}
                    placeholder="Buscar por asignatura, carrera o docente"
                    onChange={(event) => setFilters((current) => ({ ...current, q: event.target.value }))}
                  />
                </Field>
              }
              filters={
                <>
                  <Field>
                    <FieldLabel htmlFor="library-history-who" className="sr-only">
                      Revisados por
                    </FieldLabel>
                    <Select value={filters.who} name="who" onValueChange={(who) => setFilters((current) => ({ ...current, who }))}>
                      <SelectTrigger id="library-history-who">
                        <SelectValue placeholder="Toda la biblioteca" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="all">Toda la biblioteca</SelectItem>
                          {WHO_OPTIONS.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="library-history-faculty" className="sr-only">
                      Facultad
                    </FieldLabel>
                    <Select value={filters.faculty} name="faculty" onValueChange={(faculty) => setFilters((current) => ({ ...current, faculty }))}>
                      <SelectTrigger id="library-history-faculty">
                        <SelectValue placeholder="Todas las facultades" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="all">Todas las facultades</SelectItem>
                          {(data.faculties ?? []).map((faculty) => (
                            <SelectItem key={faculty.id} value={faculty.id}>
                              {faculty.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                  <SortSelect sort={sort} inputId="library-history-sort" />
                </>
              }
            />
          </form>
          <SyllabusArchiveBar selection={selection} approved={approved} />
          <SortStatus sort={sort} />
          <RefreshingList busy={query.isPlaceholderData}>
            <SyllabusHistoryTable
              entries={data.reviews.data.map(entryOf)}
              sort={sort}
              selection={selection}
              empty={filters.who === "mine" ? "No hay sílabos revisados por usted con estos filtros" : filtersActive ? "Ningún sílabo coincide con los filtros" : "No hay sílabos en este período"}
              onOpen={(entry) => router.push(entry.href)}
            />
          </RefreshingList>
          <TablePagination meta={data.reviews} label="Paginación del historial de biblioteca" onPageChange={(page) => void load(page)} />
        </div>
      ) : null}
    </HistoryPeriodFrame>
  )
}
