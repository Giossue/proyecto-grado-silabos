"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useEffect, useState, type FormEvent } from "react"
import { appliedFilter } from "@/components/domain/AppliedFilters"
import { ApiError } from "@/api/client"
import type { LibraryReviewItem } from "@/api/library"
import { EmptyState } from "@/components/domain/EmptyState"
import { FilterToolbar } from "@/components/domain/FilterToolbar"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { RefreshingList } from "@/components/domain/RefreshingList"
import { SelectionToggle } from "@/components/domain/SelectionToggle"
import { careersText, facultyName, HistoryCareers, HistoryCareersSkeleton, HistoryTrail, type HistoryCareer } from "@/components/domain/syllabus/HistoryCareers"
import { HistoryPeriodFrame, HistoryPeriods } from "@/components/domain/syllabus/HistoryPeriods"
import { NO_APPROVED, SyllabusArchiveBar } from "@/components/domain/syllabus/SyllabusArchiveBar"
import { SyllabusHistoryTable, type HistoryEntry } from "@/components/domain/syllabus/SyllabusHistoryTable"
import { TablePagination } from "@/components/domain/TablePagination"
import { SortSelect, SortStatus } from "@/components/domain/TableSort"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { normalizeSearch } from "@/composables/useClientFilter"
import { useSelection } from "@/composables/useSelection"
import { NO_SORT, useServerSort, type ServerSortColumns } from "@/composables/useServerSort"
import { queryErrorMessage, sameKey } from "@/lib/queryClient"
import { paths } from "@/lib/routes"
import { queryOf, queryPage, queryText, syncFilters } from "@/lib/urlFilters"
import { libraryHistoryQuery } from "@/queries/library"

type Filters = { q: string; career: string; period: string; who: string; sort: string; dir: string }

const WHO_OPTIONS = [{ value: "mine", label: "Solo mis revisiones" }]

const NO_FILTERS: Filters = { q: "", career: "", period: "", who: "all", sort: "", dir: "" }

const SORT_COLUMNS = {
  subject: { label: "Asignatura" },
  parallel: { label: "Paralelo" },
  career: { label: "Carrera" },
  teacher: { label: "Docente" },
  state: { label: "Estado" },
} satisfies ServerSortColumns

const LOAD_ERROR = "No se pudo cargar el historial de biblioteca"

const address = (period: string, career = ""): string => `${paths.library.history}?${new URLSearchParams({ period, ...(career ? { career } : {}) })}`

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

const named = (careers: HistoryCareer[], search: string): HistoryCareer[] => {
  const term = normalizeSearch(search.trim())
  return careers.filter(({ name, faculty }) => normalizeSearch(`${name} ${faculty ?? ""}`).includes(term))
}

export default function LibraryHistoryPage() {
  const params = useSearchParams()
  const period = params.get("period")
  const career = params.get("career") ?? ""

  return period ? <PeriodSyllabi key={`${period}/${career}`} period={period} career={career} /> : <Periods />
}

function Periods() {
  const query = useQuery(libraryHistoryQuery(1, NO_FILTERS))
  const periods = query.data?.periods.map((period) => ({ ...period, detail: careersText(period.careers_count) })) ?? null

  return <HistoryPeriods path={paths.library.history} periods={periods} error={queryErrorMessage(query, LOAD_ERROR)} onRetry={() => void query.refetch()} />
}

/**
 * Un período: una tarjeta por facultad con sus carreras y, al elegir una, la tabla. Con una sola carrera sale la tabla
 * de una vez, y al buscar salen juntos los sílabos de todas.
 */
function PeriodSyllabi({ period, career }: { period: string; career: string }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [initial] = useState(() => {
    const query = queryOf(searchParams)
    return { filters: { q: queryText(query.q), career, period, who: query.mine === "1" ? "mine" : "all", ...NO_SORT }, page: queryPage(query.page) }
  })
  const [filters, setFilters] = useState<Filters>(initial.filters)
  const [applied, setApplied] = useState(initial)
  const query = useQuery({ ...libraryHistoryQuery(applied.page, applied.filters), placeholderData: keepPreviousData })
  const data = query.data ?? null
  const selection = useSelection()
  const approved = data?.approved ?? NO_APPROVED
  const rejected = query.error instanceof ApiError && query.error.status === 422
  const error = rejected ? null : queryErrorMessage(query, LOAD_ERROR)
  const filtersActive = filters.q !== "" || filters.who !== "all"
  const info = data?.periods.find(({ id }) => id === period)
  const several = (info?.careers_count ?? 0) > 1
  const chosen = data?.careers.find(({ id }) => id === career) ?? (several ? undefined : data?.careers[0])
  const searched = applied.filters.q.trim()
  const browsing = career === "" && several && searched === ""
  const found = career === "" && several && searched !== "" ? named(data?.careers ?? [], searched) : []

  useEffect(() => {
    if (rejected) router.replace(paths.library.history)
  }, [rejected, router])

  useEffect(() => {
    if (query.isPlaceholderData || !query.data) return
    const current = applied.filters
    syncFilters(router, { q: current.q, period: current.period, career: current.career, mine: current.who === "mine" ? "1" : "" }, applied.page)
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

  const change = (next: Partial<Filters>): void => {
    const current = { ...filters, ...next }
    setFilters(current)
    void load(1, current)
  }

  const sort = useServerSort({
    columns: SORT_COLUMNS,
    value: filters,
    total: data?.reviews.total,
    onSort: change,
    onChoose: (next) => setFilters((current) => ({ ...current, ...next })),
  })

  const placeholder = career !== "" || !several ? "Buscar por asignatura o docente" : "Buscar carrera, asignatura o docente"
  const codeTitle = info ? `Período ${info.code}` : null

  return (
    <HistoryPeriodFrame
      title={career === "" ? codeTitle : (chosen?.name ?? codeTitle)}
      description={chosen && info ? <HistoryTrail parts={career === "" ? [facultyName(chosen.faculty), chosen.name] : [info.code, facultyName(chosen.faculty)]} /> : undefined}
      back={career !== "" && several ? { href: address(period), label: "Volver a las facultades" } : { href: paths.library.history, label: "Volver a los períodos" }}
      loading={!data && !error}
    >
      {error ? (
        <LoadErrorState message={error} onRetry={() => void load()} />
      ) : !data ? (
        career === "" ? <HistoryCareersSkeleton /> : <LoadingSkeleton columns={4} filters selection centered={[2]} badges={[4]} cardLines={3} />
      ) : (
        <div className="flex flex-col gap-4">
          <form onSubmit={submit}>
            <FilterToolbar
              active={filtersActive}
              onClear={() => change({ q: "", who: "all" })}
              actions={!browsing && (approved.total > 0 || selection.active) ? <SelectionToggle active={selection.active} onChange={selection.setActive} /> : null}
              applied={appliedFilter(filters.who, WHO_OPTIONS, () => change({ who: "all" }), "Revisados por")}
              search={
                <Field>
                  <FieldLabel htmlFor="library-history-search" className="sr-only">
                    {placeholder}
                  </FieldLabel>
                  <Input
                    id="library-history-search"
                    value={filters.q}
                    type="search"
                    maxLength={120}
                    placeholder={placeholder}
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
                  {browsing ? null : <SortSelect sort={sort} inputId="library-history-sort" />}
                </>
              }
            />
          </form>
          {browsing ? (
            <RefreshingList busy={query.isPlaceholderData}>
              {data.careers.length === 0 ? <EmptyState title="No hay sílabos revisados por usted en este período" /> : <HistoryCareers careers={data.careers} address={({ id }) => address(period, id)} />}
            </RefreshingList>
          ) : (
            <>
              {found.length === 0 ? null : <HistoryCareers careers={found} address={({ id }) => address(period, id)} />}
              {found.length > 0 && data.reviews.total === 0 ? null : (
                <>
                  <SyllabusArchiveBar selection={selection} approved={approved} />
                  <SortStatus sort={sort} />
                  <RefreshingList busy={query.isPlaceholderData}>
                    <SyllabusHistoryTable
                      without={career !== "" || !several ? ["career"] : []}
                      entries={data.reviews.data.map(entryOf)}
                      sort={sort}
                      selection={selection}
                      empty={filters.who === "mine" ? "No hay sílabos revisados por usted con estos filtros" : filtersActive ? "Ningún sílabo coincide con la búsqueda" : "No hay sílabos en este período"}
                      onOpen={(entry) => router.push(entry.href)}
                    />
                  </RefreshingList>
                  <TablePagination meta={data.reviews} label="Paginación del historial de biblioteca" onPageChange={(page) => void load(page)} />
                </>
              )}
            </>
          )}
        </div>
      )}
    </HistoryPeriodFrame>
  )
}
