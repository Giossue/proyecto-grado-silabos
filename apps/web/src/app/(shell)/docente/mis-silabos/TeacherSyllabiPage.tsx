"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useEffect, useState, type FormEvent, type KeyboardEvent } from "react"
import { appliedFilter } from "@/components/domain/AppliedFilters"
import { ApiError } from "@/api/client"
import { parallelLabel } from "@/lib/parallelLabel"
import { EmptyState } from "@/components/domain/EmptyState"
import { FilterToolbar } from "@/components/domain/FilterToolbar"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { SelectionToggle } from "@/components/domain/SelectionToggle"
import { NO_APPROVED, SyllabusArchiveBar } from "@/components/domain/syllabus/SyllabusArchiveBar"
import { KeptVersionDialog, versionDetail, VersionRow } from "@/components/domain/syllabus/SyllabusVersionsDialog"
import { SyllabusStateBadge } from "@/components/domain/SyllabusStateBadge"
import { RefreshingList } from "@/components/domain/RefreshingList"
import { TablePagination } from "@/components/domain/TablePagination"
import { CardArrow } from "@/components/domain/CardArrow"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useSelection } from "@/composables/useSelection"
import { queryErrorMessage, sameKey } from "@/lib/queryClient"
import { activateRow, cardTitleClass, clickableCardClass, highlightCardClass } from "@/lib/rowActivation"
import { cn } from "@/lib/utils"
import { paths } from "@/lib/routes"
import { rememberSyllabusPreview } from "@/components/domain/syllabus/syllabusPreview"
import { SYLLABUS_VISIBLE_STATUS_OPTIONS, visibleStatusResponsible } from "@silabos/shared/lib/syllabusVisibleStatus"
import { queryOf, queryPage, queryText, syncFilters } from "@/lib/urlFilters"
import type { SyllabusRow, SyllabusVersion } from "@/api/syllabi"
import { teacherSyllabiQuery } from "@/queries/teacher"

type Filters = { q: string; state: string }

const SENT_STATES = ["en_revision", "aprobado"]

const NO_VERSIONS: SyllabusVersion[] = []

const awaitsTeacher = (syllabus: SyllabusRow): boolean =>
  visibleStatusResponsible(syllabus.estado_visible) === "docente" && (syllabus.proceso_disponibilidad ?? "disponible") === "disponible"

const isFiltered = ({ q, state }: Filters): boolean => q !== "" || state !== "all"

export default function TeacherSyllabiPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [initial] = useState(() => {
    const query = queryOf(searchParams)
    return { filters: { q: queryText(query.q), state: queryText(query.state) || "all" }, page: queryPage(query.page) }
  })
  const [filters, setFilters] = useState<Filters>(initial.filters)
  const [applied, setApplied] = useState(initial)
  const query = useQuery({ ...teacherSyllabiQuery(applied.page, applied.filters), placeholderData: keepPreviousData })
  const lastPage = query.data?.syllabi.last_page ?? 1
  const emptyPage = query.data?.syllabi.data.length === 0 && query.data.syllabi.total > 0
  const beyond = emptyPage && !query.isPlaceholderData && applied.page > lastPage
  const result = beyond || (emptyPage && query.isPlaceholderData) ? null : (query.data ?? null)
  const selection = useSelection()
  const approved = result?.approved ?? NO_APPROVED
  const [period, setPeriod] = useState<string | null>(null)
  const [keptVersion, setKeptVersion] = useState<SyllabusVersion | null>(null)
  const unauthorized = query.error instanceof ApiError && query.error.status === 401
  const error = unauthorized ? null : queryErrorMessage(query, "No se pudieron cargar sus sílabos")
  const filtersActive = isFiltered(filters)
  const nothing = result?.syllabi.total === 0 && !query.isPlaceholderData && !isFiltered(applied.filters) && !filtersActive
  const keptVersions = applied.page === 1 && !isFiltered(applied.filters) ? (result?.kept_versions ?? NO_VERSIONS) : NO_VERSIONS
  const periods = [...new Set((result?.syllabi.data ?? []).map((syllabus) => syllabus.period))]
  const singlePeriod = periods.length === 1 ? periods[0]! : null

  if (beyond) setApplied({ ...applied, page: lastPage })
  if (singlePeriod !== null && singlePeriod !== period) setPeriod(singlePeriod)

  useEffect(() => {
    if (unauthorized) router.replace(paths.login)
  }, [router, unauthorized])

  useEffect(() => {
    if (query.isPlaceholderData || !query.data) return
    syncFilters(router, { q: applied.filters.q, state: applied.filters.state }, applied.page)
  }, [applied, query.data, query.isPlaceholderData, router])

  const load = (page = 1, current: Filters = filters): Promise<void> => {
    const next = { page, filters: current }
    if (sameKey(next, applied)) return query.refetch().then(() => undefined)
    setApplied(next)
    return Promise.resolve()
  }

  const removeFilter = (key: keyof Filters): void => {
    const next = { ...filters, [key]: "all" }
    setFilters(next)
    void load(1, next)
  }

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    void load()
  }

  const clearFilters = (): void => {
    const cleared = { q: "", state: "all" }
    setFilters(cleared)
    void load(1, cleared)
  }

  const openSyllabus = (id: string, state: string): void => {
    rememberSyllabusPreview(id, SENT_STATES.includes(state))
    router.push(paths.teacher.syllabus(id))
  }

  const openWithKey = (event: KeyboardEvent<HTMLDivElement>, id: string, state: string): void => {
    if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return
    event.preventDefault()
    openSyllabus(id, state)
  }

  const firstLoad = !result && !error

  return (
    <PageFrame
      title={period ? `Sílabos - Periodo ${period}` : "Mis sílabos"}
      size="large"
      loading={firstLoad}
    >
      {error ? <LoadErrorState message={error} onRetry={() => void load()} /> : null}
      {result && !nothing ? (
        <form onSubmit={submit}>
          <FilterToolbar
            active={filtersActive}
            onClear={clearFilters}
            actions={approved.total > 0 || selection.active ? <SelectionToggle active={selection.active} onChange={selection.setActive} /> : null}
            applied={appliedFilter(filters.state, SYLLABUS_VISIBLE_STATUS_OPTIONS, () => removeFilter("state"), "Estado")}
            search={
              <Field>
                <FieldLabel htmlFor="syllabi-search" className="sr-only">
                  Buscar por asignatura
                </FieldLabel>
                <Input
                  id="syllabi-search"
                  value={filters.q}
                  type="search"
                  maxLength={120}
                  placeholder="Buscar por asignatura"
                  onChange={(event) => setFilters((current) => ({ ...current, q: event.target.value }))}
                />
              </Field>
            }
            filters={
              <Field>
                <FieldLabel htmlFor="syllabi-state" className="sr-only">
                  Estado
                </FieldLabel>
                <Select value={filters.state} name="state" onValueChange={(state) => setFilters((current) => ({ ...current, state }))}>
                  <SelectTrigger id="syllabi-state">
                    <SelectValue placeholder="Todos los estados" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos los estados</SelectItem>
                    {SYLLABUS_VISIBLE_STATUS_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            }
          />
        </form>
      ) : null}
      <SyllabusArchiveBar selection={selection} approved={approved} />
      {firstLoad ? (
        <LoadingSkeleton variant="syllabus-cards" rows={4} />
      ) : result && result.syllabi.data.length === 0 ? (
        <EmptyState title={nothing ? "No hay sílabos asignados" : "Ningún sílabo coincide con la búsqueda"} />
      ) : result ? (
        <RefreshingList busy={query.isPlaceholderData}>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-label="Mis sílabos">
            {result.syllabi.data.map((syllabus) => {
              const selectable = syllabus.state === "aprobado"
              return (
                <li key={syllabus.id}>
                  <Card
                    className={cn("relative h-full outline-hidden focus-ring", !selection.active || selectable ? `${clickableCardClass} ${highlightCardClass}` : "opacity-60")}
                    {...(selection.active
                      ? { onClick: (event) => (selectable ? activateRow(event.nativeEvent, () => selection.toggle(syllabus.id)) : undefined) }
                      : {
                          tabIndex: 0,
                          "aria-label": `Abrir sílabo de ${syllabus.subject}`,
                          onClick: () => openSyllabus(syllabus.id, syllabus.state),
                          onKeyDown: (event) => openWithKey(event, syllabus.id, syllabus.state),
                        })}
                  >
                    {selection.active && selectable ? (
                      <Checkbox
                        className="absolute top-3 right-3"
                        checked={selection.ids.has(syllabus.id)}
                        aria-label={`Seleccionar ${syllabus.subject}, ${parallelLabel(syllabus)}`}
                        onCheckedChange={() => selection.toggle(syllabus.id)}
                      />
                    ) : !selection.active && awaitsTeacher(syllabus) ? (
                      <span data-pending className="absolute top-3 right-3 size-2 rounded-full bg-destructive">
                        <span className="sr-only">Pendiente</span>
                      </span>
                    ) : null}
                    <CardHeader className={cn(selection.active && selectable && "pr-10")}>
                      <h2 data-slot="card-title" className={`${cardTitleClass} font-heading leading-snug font-medium`}>
                        {syllabus.subject}
                      </h2>
                      <p className="text-sm text-muted-foreground">{parallelLabel(syllabus)}</p>
                      {syllabus.shift ? <p className="text-sm text-muted-foreground">{syllabus.shift}</p> : null}
                    </CardHeader>
                    <CardContent className="mt-auto flex items-center gap-2 text-sm">
                      <SyllabusStateBadge status={syllabus.estado_visible} />
                      {selection.active ? null : <CardArrow />}
                    </CardContent>
                  </Card>
                </li>
              )
            })}
          </ul>
        </RefreshingList>
      ) : null}
      {result && result.syllabi.data.length > 0 ? (
        <TablePagination meta={result.syllabi} label="Paginación de mis sílabos" onPageChange={(page) => void load(page)} />
      ) : null}
      {keptVersions.length > 0 ? (
        <section className="flex flex-col gap-3" aria-labelledby="kept-versions" data-kept-versions="">
          <h2 id="kept-versions" className="font-heading text-lg font-medium">
            Paralelos que ya no están a su cargo
          </h2>
          <ul className="flex flex-col divide-y overflow-hidden rounded-md border bg-card">
            {keptVersions.map((version) => (
              <li key={version.id}>
                <VersionRow title={`${version.subject}, paralelo ${version.parallel}`} detail={versionDetail(version)} onOpen={() => setKeptVersion(version)} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <KeptVersionDialog version={keptVersion} onClose={() => setKeptVersion(null)} />
    </PageFrame>
  )
}
