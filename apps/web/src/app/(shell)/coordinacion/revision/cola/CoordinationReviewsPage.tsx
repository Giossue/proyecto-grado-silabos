"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useEffect, useState, type FormEvent } from "react"
import { EmptyState } from "@/components/domain/EmptyState"
import { FilterToolbar } from "@/components/domain/FilterToolbar"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { MallaToolbar } from "@/components/domain/academic/curriculum/MallaToolbar"
import { PageFrame } from "@/components/domain/PageFrame"
import { TableCardLine } from "@/components/domain/TableCardLine"
import { RefreshingList } from "@/components/domain/RefreshingList"
import { TablePagination } from "@/components/domain/TablePagination"
import { SortableHead, SortSelect, SortStatus } from "@/components/domain/TableSort"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableEmpty, TableHeader, TableRow } from "@/components/ui/table"
import { NO_SORT, useServerSort, type ServerSortColumns, type ServerSortState } from "@/composables/useServerSort"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { queryErrorMessage, sameKey } from "@/lib/queryClient"
import { paths, reviewAreaPaths } from "@/lib/routes"
import { activateRow, clickableRowClass, rowLinkClass } from "@/lib/rowActivation"
import { queryOf, queryPage, queryText, syncFilters } from "@/lib/urlFilters"
import { dashboardSummaryQuery } from "@/queries/dashboard"
import { mallasQuery } from "@/queries/careerAcademics"
import { coordinationQueueQuery } from "@/queries/reviews"
import { setupChecklistState } from "@/state/setupChecklist"

const SORT_COLUMNS = {
  subject: { label: "Asignatura" },
  code: { label: "Código" },
  teacher: { label: "Docente" },
  revision: { label: "Revisión", type: "number" },
  submitted: { label: "Enviado", type: "date" },
} satisfies ServerSortColumns

const submittedOn = (value: string | null): string => (value ? formatDateDisplay(value, { dateStyle: "medium" }) : "—")

export default function CoordinationReviewsPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [initial] = useState(() => {
    const query = queryOf(searchParams)

    return {
      page: queryPage(query.page),
      search: queryText(query.q) || queryText(query.search),
      malla: queryText(query.malla) || "all",
      sort: NO_SORT,
    }
  })
  const [applied, setApplied] = useState({ page: initial.page, search: initial.search, malla: initial.malla, sort: initial.sort })
  const [sorting, setSorting] = useState<ServerSortState>(initial.sort)
  const reviews = useQuery({ ...coordinationQueueQuery(applied.page, applied.search, applied.sort, applied.malla), placeholderData: keepPreviousData })
  const summaryQuery = useQuery(dashboardSummaryQuery())
  const data = reviews.data ?? null
  const summary = summaryQuery.data ?? null
  const loading = reviews.isFetching
  const error = queryErrorMessage(reviews, "No se pudo cargar la cola de revisión")
  const [search, setSearch] = useState(initial.search)
  const [malla, setMalla] = useState(initial.malla)
  const mallas = useQuery(mallasQuery()).data ?? []
  const chosenMalla = mallas.find((item) => item.id === malla) ?? null
  const filtersActive = search !== ""
  const nothing = data?.syllabi.total === 0 && !reviews.isPlaceholderData && applied.search === "" && applied.malla === "all" && !filtersActive
  const area = reviewAreaPaths()

  useEffect(() => {
    if (summary?.setup !== undefined) setupChecklistState.update(summary.setup)
  }, [summary])

  useEffect(() => {
    if (reviews.isPlaceholderData || reviews.data === undefined) return
    if (reviews.data === null) {
      router.replace(paths.dashboard)
      return
    }
    syncFilters(router, { q: applied.search, malla: applied.malla }, applied.page)
  }, [applied, reviews.data, reviews.isPlaceholderData, router])

  const load = (page = 1, withSummary = false, currentSearch = search, currentSort = sorting, currentMalla = malla): Promise<void> => {
    if (withSummary) void summaryQuery.refetch()
    const next = { page, search: currentSearch, malla: currentMalla, sort: currentSort }
    if (sameKey(next, applied)) return reviews.refetch().then(() => undefined)
    setApplied(next)
    return Promise.resolve()
  }

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    void load()
  }

  const clearFilters = (): void => {
    setSearch("")
    void load(1, false, "")
  }

  const chooseMalla = (value: string): void => {
    setMalla(value)
    void load(1, false, search, sorting, value)
  }

  const sort = useServerSort({
    columns: SORT_COLUMNS,
    value: sorting,
    total: data?.syllabi.total,
    onSort: (next) => {
      setSorting(next)
      void load(1, false, search, next)
    },
    onChoose: setSorting,
  })

  const openReview = (revisionId: string): void => router.push(area.review(revisionId))
  const periods = [...new Set((data?.syllabi.data ?? []).map((item) => item.period))]

  return (
    <PageFrame
      title={periods.length === 1 ? `Cola de revisión - Periodo ${periods[0]}` : "Cola de revisión"}
      size="medium"
      loading={!data && !error}
    >
      {error ? (
        <LoadErrorState message={error} onRetry={() => void load(1, true)} />
      ) : loading && !data ? (
        <LoadingSkeleton columns={5} malla filters="mobile" centered={[4]} cardLines={3} />
      ) : null}
      {nothing ? <EmptyState title="No hay sílabos por revisar" /> : null}
      {data && !nothing ? (
        <div className="flex flex-col gap-4">
          {mallas.length > 0 ? <MallaToolbar className="max-sm:max-w-none" mallas={mallas} selected={chosenMalla} allLabel="Todas las mallas" onSelect={chooseMalla} /> : null}
          <form onSubmit={submit}>
            <FilterToolbar
              active={filtersActive}
              onClear={clearFilters}
              search={
                <Field>
                  <FieldLabel htmlFor="review-search" className="sr-only">
                    Buscar por asignatura
                  </FieldLabel>
                  <Input id="review-search" value={search} type="search" maxLength={120} placeholder="Buscar por asignatura" onChange={(event) => setSearch(event.target.value)} />
                </Field>
              }
              sort={<SortSelect sort={sort} inputId="review-sort" />}
            />
          </form>
          <SortStatus sort={sort} />
          <RefreshingList busy={reviews.isPlaceholderData}>
            <Table label="Revisiones de coordinación">
              <TableHeader>
                <TableRow>
                  <SortableHead sort={sort} column="subject">
                    Asignatura
                  </SortableHead>
                  <SortableHead sort={sort} column="code">
                    Código
                  </SortableHead>
                  <SortableHead sort={sort} column="teacher">
                    Docente
                  </SortableHead>
                  <SortableHead sort={sort} column="revision" className="text-center">
                    Revisión
                  </SortableHead>
                  <SortableHead sort={sort} column="submitted">
                    Enviado
                  </SortableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.syllabi.data.map((item) => (
                  <TableRow
                    key={item.id}
                    className={clickableRowClass}
                    onClick={(event) => activateRow(event.nativeEvent, () => openReview(item.revision_id))}
                  >
                    <TableCell className="sm:min-w-40!">
                      <div>
                        <Link href={area.review(item.revision_id)} className={rowLinkClass}>{item.subject}</Link>
                      </div>
                      <TableCardLine>{item.code}</TableCardLine>
                      <TableCardLine>{item.teachers.join(", ")}</TableCardLine>
                      <TableCardLine>
                        N.º {item.revision_number} · {submittedOn(item.submitted_at)}
                      </TableCardLine>
                    </TableCell>
                    <TableCell className="whitespace-nowrap" data-card-hide="true">{item.code}</TableCell>
                    <TableCell className="sm:min-w-40!" data-card-hide="true">{item.teachers.join(", ")}</TableCell>
                    <TableCell className="text-center" data-card-hide="true">
                      N.º {item.revision_number}
                    </TableCell>
                    <TableCell data-card-hide="true">
                      {submittedOn(item.submitted_at)}
                    </TableCell>
                  </TableRow>
                ))}
                {data.syllabi.data.length === 0 ? <TableEmpty colSpan={5}>Ningún sílabo coincide con la búsqueda</TableEmpty> : null}
              </TableBody>
            </Table>
          </RefreshingList>
          <TablePagination meta={data.syllabi} label="Paginación de expedientes en revisión" onPageChange={(page) => void load(page)} />
        </div>
      ) : null}
    </PageFrame>
  )
}
