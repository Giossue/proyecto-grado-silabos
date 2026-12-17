"use client"

import { ArrowLeft, FileText } from "lucide-react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useEffect, useState, type FormEvent } from "react"
import { ApiError } from "@/api/client"
import { type CoordinationHistoryItem } from "@/api/reviews"
import { EmptyState } from "@/components/domain/EmptyState"
import { FilterToolbar } from "@/components/domain/FilterToolbar"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { TableCardLine } from "@/components/domain/TableCardLine"
import { TablePagination } from "@/components/domain/TablePagination"
import { SortableHead, SortSelect, SortStatus } from "@/components/domain/TableSort"
import { Button } from "@/components/ui/button"
import { Card, CardHeader } from "@/components/ui/card"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { serverSortOf, useServerSort, type ServerSortColumns, type ServerSortState } from "@/composables/useServerSort"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { goBack } from "@/lib/goBack"
import { openRevisionPdf } from "@/lib/openPdf"
import { queryErrorMessage, sameKey } from "@/lib/queryClient"
import { paths } from "@/lib/routes"
import { activateRow, cardTitleClass, clickableCardClass, clickableRowClass, rowLinkClass } from "@/lib/rowActivation"
import { toast } from "@/lib/toast"
import { queryOf, queryPage, queryText, syncFilters } from "@/lib/urlFilters"
import { coordinationHistoryQuery } from "@/queries/reviews"

type Filters = { q: string; period: string; sort: string; dir: string }

const NO_FILTERS: Filters = { q: "", period: "all", sort: "", dir: "" }

const periodPath = (period: string, search: string): string =>
  `${paths.coordination.periodHistory}?${new URLSearchParams(search ? { period, q: search } : { period })}`

const approvedCount = (count: number): string => (count === 1 ? "1 sílabo aprobado" : `${count} sílabos aprobados`)

const matchCount = (count: number): string => (count === 1 ? "1 sílabo coincide" : `${count} sílabos coinciden`)

const SORT_COLUMNS = {
  subject: { label: "Asignatura" },
  code: { label: "Código" },
  parallel: { label: "Paralelos" },
  author: { label: "Elaborado por" },
  approved: { label: "Aprobado", type: "date" },
} satisfies ServerSortColumns

const formatApprovedAt = (value: string | null): string => (value ? formatDateDisplay(value, { dateStyle: "medium" }) : "—")

export default function CoordinationHistoryPage() {
  const period = useSearchParams().get("period")

  return period ? <PeriodSyllabi key={period} periodId={period} /> : <PeriodCards />
}

function PeriodCards() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [search, setSearch] = useState(() => queryText(queryOf(searchParams).q))
  const [applied, setApplied] = useState(search)
  const query = useQuery({ ...coordinationHistoryQuery(1, { ...NO_FILTERS, q: applied }), placeholderData: keepPreviousData })
  const periods = query.data?.periods ?? null
  const error = queryErrorMessage(query, "No se pudo cargar el historial")
  const term = applied.trim()

  useEffect(() => {
    if (query.isPlaceholderData || !query.data) return
    syncFilters(router, { q: applied }, 1)
  }, [applied, query.data, query.isPlaceholderData, router])

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    setApplied(search)
  }

  const clear = (): void => {
    setSearch("")
    setApplied("")
  }

  return (
    <PageFrame title="Historial" size="wide" loading={!periods && !error}>
      {error ? (
        <LoadErrorState message={error} onRetry={() => void query.refetch()} />
      ) : !periods ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-(--control-height) w-full" />
          <LoadingSkeleton variant="cards" rows={3} />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <form onSubmit={submit}>
            <FilterToolbar
              active={search !== ""}
              onClear={clear}
              search={
                <Field>
                  <FieldLabel htmlFor="coordination-periods-search" className="sr-only">
                    Buscar por período, asignatura o código
                  </FieldLabel>
                  <Input
                    id="coordination-periods-search"
                    value={search}
                    type="search"
                    maxLength={120}
                    placeholder="Buscar por período, asignatura o código"
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </Field>
              }
            />
          </form>
          {periods.length === 0 ? (
            <EmptyState title={term ? "Ningún período coincide con la búsqueda" : "No hay sílabos aprobados de períodos anteriores"} />
          ) : (
            <ul data-tour="history-periods" aria-label="Períodos anteriores" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {periods.map((period) => {
                const bySubject = term !== "" && !period.code.toLowerCase().includes(term.toLowerCase())
                const href = periodPath(period.id, bySubject ? term : "")

                return (
                  <li key={period.id}>
                    <Card
                      className={`${clickableCardClass} h-full transition-interactive hover:bg-muted/50`}
                      onClick={(event) => activateRow(event.nativeEvent, () => router.push(href))}
                    >
                      <CardHeader>
                        <h2 data-slot="card-title" className="font-heading leading-snug font-medium">
                          <Link href={href} className={`${cardTitleClass} rounded-xs outline-hidden focus-visible:underline focus-ring`}>
                            {period.code}
                          </Link>
                        </h2>
                        <p className="text-sm text-muted-foreground">{bySubject ? matchCount(period.syllabi_count) : approvedCount(period.syllabi_count)}</p>
                      </CardHeader>
                    </Card>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </PageFrame>
  )
}

function PeriodSyllabi({ periodId }: { periodId: string }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [initial] = useState(() => {
    const query = queryOf(searchParams)
    return {
      filters: { q: queryText(query.q), period: periodId, ...serverSortOf(SORT_COLUMNS, queryText(query.sort), queryText(query.dir)) },
      page: queryPage(query.page),
    }
  })
  const [filters, setFilters] = useState<Filters>(initial.filters)
  const [applied, setApplied] = useState(initial)
  const query = useQuery({ ...coordinationHistoryQuery(applied.page, applied.filters), placeholderData: keepPreviousData })
  const data = query.data ?? null
  const loading = query.isFetching
  const periodRejected = query.error instanceof ApiError && query.error.status === 422
  const error = periodRejected ? null : queryErrorMessage(query, "No se pudo cargar el historial")
  const [openingPdf, setOpeningPdf] = useState<string | null>(null)
  const filtersActive = filters.q !== ""
  const code = data?.periods.find((period) => period.id === periodId)?.code ?? null

  useEffect(() => {
    if (periodRejected) router.replace(paths.coordination.periodHistory)
  }, [periodRejected, router])

  useEffect(() => {
    if (query.isPlaceholderData || !query.data) return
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
    const cleared = { ...NO_FILTERS, period: periodId, sort: filters.sort, dir: filters.dir }
    setFilters(cleared)
    void load(1, cleared)
  }

  const applySort = (next: ServerSortState): void => {
    const current = { ...filters, ...next }
    setFilters(current)
    void load(1, current)
  }

  const sort = useServerSort({
    columns: SORT_COLUMNS,
    value: filters,
    total: data?.syllabi.total,
    onSort: applySort,
    onChoose: (next) => setFilters((current) => ({ ...current, ...next })),
  })

  const open = (item: CoordinationHistoryItem): void => router.push(paths.coordination.review(item.revision_id))

  const openPdf = async (item: CoordinationHistoryItem): Promise<void> => {
    setOpeningPdf(item.revision_id)
    const failure = await openRevisionPdf(item.revision_id)
    setOpeningPdf(null)
    if (failure) toast.error(failure)
  }

  return (
    <PageFrame
      title={code ? `Período ${code}` : "Historial"}
      size="wide"
      loading={!data && !error}
      eyebrow={
        <Button type="button" variant="link" size="sm" className="h-auto px-0" onClick={() => goBack(router, paths.coordination.periodHistory)}>
          <ArrowLeft aria-hidden="true" />
          Volver a los períodos
        </Button>
      }
    >
      {error ? (
        <LoadErrorState message={error} onRetry={() => void load()} />
      ) : loading && !data ? (
        <LoadingSkeleton variant="table" columns={6} actions={false} />
      ) : null}
      {data ? (
        <div className="flex flex-col gap-4">
          <form onSubmit={submit}>
            <FilterToolbar
              active={filtersActive}
              onClear={clearFilters}
              search={
                <Field>
                  <FieldLabel htmlFor="coordination-history-search" className="sr-only">
                    Buscar por asignatura o código
                  </FieldLabel>
                  <Input
                    id="coordination-history-search"
                    value={filters.q}
                    type="search"
                    maxLength={120}
                    placeholder="Buscar por asignatura o código"
                    onChange={(event) => setFilters((current) => ({ ...current, q: event.target.value }))}
                  />
                </Field>
              }
              filters={<SortSelect sort={sort} inputId="coordination-history-sort" />}
            />
          </form>
          <SortStatus sort={sort} />
          <Table label={code ? `Sílabos aprobados del período ${code}` : "Sílabos aprobados"}>
            <TableHeader>
              <TableRow>
                <SortableHead sort={sort} column="subject">
                  Asignatura
                </SortableHead>
                <SortableHead sort={sort} column="code">
                  Código
                </SortableHead>
                <SortableHead sort={sort} column="parallel">
                  Paralelos
                </SortableHead>
                <SortableHead sort={sort} column="author">
                  Elaborado por
                </SortableHead>
                <SortableHead sort={sort} column="approved">
                  Aprobado
                </SortableHead>
                <TableHead className="w-12 text-center">
                  <span className="sr-only">PDF</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.syllabi.data.map((item) => (
                <TableRow
                  key={item.revision_id}
                  className={clickableRowClass}
                  onClick={(event) => activateRow(event.nativeEvent, () => open(item))}
                >
                  <TableCell className="sm:min-w-40!">
                    <Link href={paths.coordination.review(item.revision_id)} className={rowLinkClass}>{item.subject}</Link>
                    <TableCardLine>
                      {item.code} · {item.parallels.length === 1 ? "Paralelo" : "Paralelos"} {item.parallels.join(", ")}
                    </TableCardLine>
                  </TableCell>
                  <TableCell data-card-hide="true">{item.code}</TableCell>
                  <TableCell data-card-hide="true">{item.parallels.join(", ")}</TableCell>
                  <TableCell className="sm:min-w-40!">{item.author ?? "—"}</TableCell>
                  <TableCell>{formatApprovedAt(item.approved_at)}</TableCell>
                  <TableCell className="text-center" data-card-no-label="true">
                    <IconTooltip label="Ver PDF">
                      <Button
                        type="button"
                        data-slot="table-actions"
                        data-table-actions
                        variant="ghost"
                        size="icon"
                        aria-label={`Ver PDF de ${item.subject}`}
                        disabled={openingPdf === item.revision_id}
                        onClick={() => void openPdf(item)}
                      >
                        {openingPdf === item.revision_id ? <Spinner /> : <FileText aria-hidden="true" />}
                      </Button>
                    </IconTooltip>
                  </TableCell>
                </TableRow>
              ))}
              {data.syllabi.data.length === 0 ? <TableEmpty colSpan={6}>No hay sílabos aprobados con esta búsqueda</TableEmpty> : null}
            </TableBody>
          </Table>
          <TablePagination meta={data.syllabi} label="Paginación del historial" onPageChange={(page) => void load(page)} />
        </div>
      ) : null}
    </PageFrame>
  )
}
