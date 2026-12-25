"use client"

import Link from "next/link"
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
import { PageFrame } from "@/components/domain/PageFrame"
import { SyllabusStateBadge } from "@/components/domain/SyllabusStateBadge"
import { libraryOutcomeLabel } from "@silabos/shared/lib/syllabusVisibleStatus"
import { SelectionCell, SelectionHead } from "@/components/domain/SelectionColumn"
import { SelectionToggle } from "@/components/domain/SelectionToggle"
import { NO_APPROVED, SyllabusArchiveBar } from "@/components/domain/syllabus/SyllabusArchiveBar"
import { TableCardLine } from "@/components/domain/TableCardLine"
import { RefreshingList } from "@/components/domain/RefreshingList"
import { TablePagination } from "@/components/domain/TablePagination"
import { SortableHead, SortSelect, SortStatus } from "@/components/domain/TableSort"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableEmpty, TableHeader, TableRow } from "@/components/ui/table"
import { useSelection } from "@/composables/useSelection"
import { NO_SORT, useServerSort, type ServerSortColumns, type ServerSortState } from "@/composables/useServerSort"
import { rememberLibraryFaculty, savedLibraryFaculty } from "@/lib/libraryFaculty"
import { LIBRARY_LIST_STATES } from "@silabos/shared/lib/libraryStates"
import { queryErrorMessage, sameKey } from "@/lib/queryClient"
import { paths } from "@/lib/routes"
import { rowLinkClass } from "@/lib/rowActivation"
import { selectableRow } from "@/lib/selectableRow"
import { cn } from "@/lib/utils"
import { queryOf, queryPage, queryText, syncFilters } from "@/lib/urlFilters"
import { libraryReviewsQuery } from "@/queries/library"

type Filters = { q: string; state: string; faculty: string; sort: string; dir: string }

const NO_FILTERS: Filters = { q: "", state: "all", faculty: "all", sort: "", dir: "" }

const SORT_COLUMNS = {
  career: { label: "Carrera" },
  faculty: { label: "Facultad" },
  subject: { label: "Asignatura" },
  responsible: { label: "Responsable" },
  state: { label: "Mi revisión" },
} satisfies ServerSortColumns

/** Lo que hizo Biblioteca en esta revisión, que no es el estado del sílabo. */
const STATE_OPTIONS = LIBRARY_LIST_STATES.map((value) => ({ value, label: libraryOutcomeLabel(value) }))

const isFiltered = ({ q, state, faculty }: Filters): boolean => q !== "" || state !== "all" || faculty !== "all"

const approvedId = (item: LibraryReviewItem): string | null => (item.syllabus_state === "aprobado" ? item.syllabus_id : null)

export default function LibraryReviewsPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [initial] = useState(() => {
    const query = queryOf(searchParams)
    return {
      filters: {
        q: queryText(query.q),
        state: queryText(query.state) || "all",
        faculty: queryText(query.faculty) || savedLibraryFaculty() || "all",
        ...NO_SORT,
      },
      page: queryPage(query.page),
    }
  })
  const [filters, setFilters] = useState<Filters>(initial.filters)
  const [applied, setApplied] = useState(initial)
  const query = useQuery({ ...libraryReviewsQuery(applied.page, applied.filters), placeholderData: keepPreviousData })
  const data = query.data ?? null
  const selection = useSelection()
  const approved = data?.approved ?? NO_APPROVED
  const loading = query.isFetching
  const facultyRejected = query.error instanceof ApiError && query.error.status === 422 && applied.filters.faculty !== "all"
  const error = facultyRejected ? null : queryErrorMessage(query, "No se pudieron cargar las revisiones de biblioteca")
  const filtersActive = isFiltered(filters)
  const nothing = data?.reviews.total === 0 && !query.isPlaceholderData && !isFiltered(applied.filters) && !filtersActive
  const periods = [...new Set((data?.reviews.data ?? []).map((item) => item.period))]
  const title = periods.length === 1 ? `Revisiones de biblioteca - Periodo ${periods[0]}` : "Revisiones de biblioteca"

  if (facultyRejected) {
    const reset = { ...applied.filters, faculty: "all" }
    setFilters(reset)
    setApplied({ page: applied.page, filters: reset })
  }

  useEffect(() => {
    if (query.isPlaceholderData || !query.data) return
    rememberLibraryFaculty(applied.filters.faculty)
    syncFilters(router, applied.filters, applied.page)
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
    const cleared = { ...NO_FILTERS, sort: filters.sort, dir: filters.dir }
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

  const open = (revision: string): void => router.push(paths.library.review(revision))
  const firstLoad = !data && !error

  return (
    <PageFrame
      title={title}
      size="medium"
      loading={firstLoad}
    >
      {error ? (
        <LoadErrorState message={error} onRetry={() => void load(1, filters)} />
      ) : loading && !data ? (
        <LoadingSkeleton columns={5} filters selection badges={[5]} cardLines={2} cardFields={1} />
      ) : null}
      {nothing ? <EmptyState title="No hay sílabos por revisar" /> : null}
      {data && !nothing ? (
        <div className="flex flex-col gap-4">
          <form onSubmit={submit}>
            <FilterToolbar
              active={filtersActive}
              onClear={clearFilters}
              actions={approved.total > 0 || selection.active ? <SelectionToggle active={selection.active} onChange={selection.setActive} /> : null}
              applied={[
                ...appliedFilter(filters.faculty, (data.faculties ?? []).map((faculty) => ({ value: faculty.id, label: faculty.name })), () => removeFilter("faculty"), "Facultad"),
                ...appliedFilter(filters.state, STATE_OPTIONS, () => removeFilter("state"), "Mi revisión"),
              ]}
              search={
                <Field>
                  <FieldLabel htmlFor="library-search" className="sr-only">
                    Buscar por asignatura, carrera o docente
                  </FieldLabel>
                  <Input
                    id="library-search"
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
                    <FieldLabel htmlFor="library-faculty" className="sr-only">
                      Facultad
                    </FieldLabel>
                    <Select value={filters.faculty} name="faculty" onValueChange={(faculty) => setFilters((current) => ({ ...current, faculty }))}>
                      <SelectTrigger id="library-faculty">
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
                  <Field>
                    <FieldLabel htmlFor="library-state" className="sr-only">
                      Mi revisión
                    </FieldLabel>
                    <Select value={filters.state} name="state" onValueChange={(state) => setFilters((current) => ({ ...current, state }))}>
                      <SelectTrigger id="library-state">
                        <SelectValue placeholder="Todas mis revisiones" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="all">Todas mis revisiones</SelectItem>
                          {STATE_OPTIONS.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>
                  <SortSelect sort={sort} inputId="library-sort" />
                </>
              }
            />
          </form>
          <SyllabusArchiveBar selection={selection} approved={approved} />
          <SortStatus sort={sort} />
          <RefreshingList busy={query.isPlaceholderData}>
            <Table label="Revisiones de biblioteca">
              <TableHeader>
                <TableRow>
                  <SelectionHead selection={selection} ids={data.reviews.data.flatMap((item) => approvedId(item) ?? [])} label="Seleccionar los sílabos aprobados de esta página" />
                  <SortableHead sort={sort} column="faculty">
                    Facultad
                  </SortableHead>
                  <SortableHead sort={sort} column="career">
                    Carrera
                  </SortableHead>
                  <SortableHead sort={sort} column="subject">
                    Asignatura
                  </SortableHead>
                  <SortableHead sort={sort} column="responsible">
                    Responsable
                  </SortableHead>
                  <SortableHead sort={sort} column="state">
                    Estado
                  </SortableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.reviews.data.map((item) => (
                  <TableRow key={item.revision_id} {...selectableRow(selection, approvedId(item), () => open(item.revision_id))}>
                    <SelectionCell selection={selection} id={approvedId(item)} label={`Seleccionar ${item.subject}, paralelo ${item.parallels.join(", ")}`} />
                    <TableCell data-card-hide="true">{item.faculty ?? "—"}</TableCell>
                    <TableCell data-card-hide="true">{item.career}</TableCell>
                    <TableCell>
                      {selection.active ? item.subject : <Link href={paths.library.review(item.revision_id)} className={rowLinkClass}>{item.subject}</Link>}
                      <TableCardLine>
                        {item.faculty ? `${item.faculty} · ` : ""}
                        {item.career}
                      </TableCardLine>
                      <TableCardLine>
                        <SyllabusStateBadge status={item.estado_visible} />
                      </TableCardLine>
                    </TableCell>
                    <TableCell className={cn(!item.responsible && "text-muted-foreground")}>{item.responsible ?? "—"}</TableCell>
                    <TableCell data-card-hide="true">
                      <SyllabusStateBadge status={item.estado_visible} />
                    </TableCell>
                  </TableRow>
                ))}
                {data.reviews.data.length === 0 ? <TableEmpty colSpan={selection.active ? 6 : 5}>Ningún sílabo coincide con la búsqueda</TableEmpty> : null}
              </TableBody>
            </Table>
          </RefreshingList>
          <TablePagination meta={data.reviews} label="Paginación de revisiones de biblioteca" onPageChange={(page) => void load(page)} />
        </div>
      ) : null}
    </PageFrame>
  )
}
