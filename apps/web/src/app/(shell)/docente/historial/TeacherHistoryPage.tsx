"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { useEffect, useMemo } from "react"
import { ApiError } from "@/api/client"
import type { HistorySyllabus } from "@/api/syllabi"
import { appliedFilter } from "@/components/domain/AppliedFilters"
import { ClientFilterBar } from "@/components/domain/ClientFilterBar"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { SelectionToggle } from "@/components/domain/SelectionToggle"
import { HistoryPeriodFrame, HistoryPeriods, type HistoryPeriod } from "@/components/domain/syllabus/HistoryPeriods"
import { SyllabusArchiveBar } from "@/components/domain/syllabus/SyllabusArchiveBar"
import { SyllabusHistoryTable, type HistoryEntry } from "@/components/domain/syllabus/SyllabusHistoryTable"
import { rememberSyllabusPreview } from "@/components/domain/syllabus/syllabusPreview"
import { TablePagination } from "@/components/domain/TablePagination"
import { SortStatus } from "@/components/domain/TableSort"
import { Field, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useClientFilter, type ClientFilterDefinition } from "@/composables/useClientFilter"
import { useClientPagination } from "@/composables/useClientPagination"
import { useSelection } from "@/composables/useSelection"
import { useTableSort, type SortColumns } from "@/composables/useTableSort"
import { failedQuery, queryErrorMessage } from "@/lib/queryClient"
import { paths } from "@/lib/routes"
import { teacherHistoryQuery } from "@/queries/teacher"
import { visibleStatusLabel } from "@silabos/shared/lib/syllabusVisibleStatus"

const NO_SYLLABI: HistorySyllabus[] = []

const searchable = (syllabus: HistorySyllabus): string[] => [syllabus.subject]

const FILTERS: Record<string, ClientFilterDefinition<HistorySyllabus>> = {
  career: { matches: (syllabus, value) => syllabus.career === value },
}

const SORT_COLUMNS = {
  subject: { label: "Asignatura", value: (syllabus: HistorySyllabus) => syllabus.subject },
  parallel: { label: "Paralelo", value: (syllabus: HistorySyllabus) => syllabus.parallels.join(", ") },
  career: { label: "Carrera", value: (syllabus: HistorySyllabus) => syllabus.career },
  state: { label: "Estado", value: (syllabus: HistorySyllabus) => visibleStatusLabel(syllabus.estado_visible) },
} satisfies SortColumns<HistorySyllabus>

/** El código del período es único: sirve de identificador en la dirección. La API ya los envía del más reciente al más antiguo. */
const periodsOf = (syllabi: HistorySyllabus[]): HistoryPeriod[] => {
  const counts = new Map<string, number>()
  for (const { period } of syllabi) counts.set(period, (counts.get(period) ?? 0) + 1)
  return [...counts].map(([code, count]) => ({ id: code, code, syllabi_count: count }))
}

const entryOf = (syllabus: HistorySyllabus): HistoryEntry => ({
  key: syllabus.id,
  href: paths.teacher.syllabus(syllabus.id),
  subject: syllabus.subject,
  parallels: syllabus.parallels,
  career: syllabus.career,
  status: syllabus.estado_visible,
  approvedId: syllabus.state === "aprobado" ? syllabus.id : null,
})

export default function TeacherHistoryPage() {
  const router = useRouter()
  const period = useSearchParams().get("period")
  const query = useQuery(teacherHistoryQuery())
  const syllabi = query.data?.syllabi ?? null
  const failed = failedQuery(query)
  const status = failed && query.error instanceof ApiError ? query.error.status : null
  const error = status === 401 ? null : queryErrorMessage(query, "No se pudo cargar su historial")
  const retry = (): void => void query.refetch()

  useEffect(() => {
    if (status === 401) router.replace(paths.login)
  }, [router, status])

  if (period === null) return <HistoryPeriods path={paths.teacher.history} periods={syllabi && periodsOf(syllabi)} error={error} onRetry={retry} />
  return <PeriodSyllabi key={period} period={period} syllabi={syllabi} error={error} onRetry={retry} />
}

function PeriodSyllabi({ period, syllabi, error, onRetry }: { period: string; syllabi: HistorySyllabus[] | null; error: string | null; onRetry: () => void }) {
  const router = useRouter()
  const all = useMemo(() => (syllabi ?? NO_SYLLABI).filter((syllabus) => syllabus.period === period), [syllabi, period])
  const careers = [...new Set(all.map((syllabus) => syllabus.career))].map((name) => ({ value: name, label: name }))
  const filter = useClientFilter(all, searchable, FILTERS, true)
  const sort = useTableSort(filter.items, SORT_COLUMNS)
  const { items: page, meta, setPage } = useClientPagination(sort.items, 20, `${filter.criteria}|${sort.criteria}`, true)
  const selection = useSelection()
  const approvedIds = filter.items.flatMap((syllabus) => entryOf(syllabus).approvedId ?? [])
  const unknown = syllabi !== null && all.length === 0

  useEffect(() => {
    if (unknown) router.replace(paths.teacher.history)
  }, [unknown, router])

  return (
    <HistoryPeriodFrame path={paths.teacher.history} code={syllabi === null ? null : period} loading={syllabi === null && error === null}>
      {error ? (
        <LoadErrorState message={error} onRetry={onRetry} />
      ) : syllabi === null ? (
        <LoadingSkeleton columns={4} filters="mobile" selection centered={[2]} badges={[4]} cardLines={3} />
      ) : (
        <div className="flex flex-col gap-4">
          <ClientFilterBar
            filter={filter}
            inputId="teacher-history-search"
            label="Buscar por asignatura"
            placeholder="Buscar por asignatura"
            sort={sort}
            applied={appliedFilter(filter.values.career, careers, () => filter.setValue("career", "all"), "Carrera")}
            actions={approvedIds.length > 0 || selection.active ? <SelectionToggle active={selection.active} onChange={selection.setActive} /> : null}
            filters={
              careers.length < 2 ? undefined : (
                <Field>
                  <FieldLabel htmlFor="teacher-history-career" className="sr-only">
                    Carrera
                  </FieldLabel>
                  <Select value={filter.values.career} onValueChange={(value) => filter.setValue("career", value)}>
                    <SelectTrigger id="teacher-history-career">
                      <SelectValue placeholder="Todas las carreras" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="all">Todas las carreras</SelectItem>
                        {careers.map((career) => (
                          <SelectItem key={career.value} value={career.value}>
                            {career.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
              )
            }
          />
          <SyllabusArchiveBar selection={selection} approved={{ total: approvedIds.length, ids: approvedIds }} />
          <SortStatus sort={sort} />
          <SyllabusHistoryTable
            without="teacher"
            entries={page.map(entryOf)}
            sort={sort}
            selection={selection}
            empty="Ningún sílabo coincide con los filtros"
            onLink={(entry) => rememberSyllabusPreview(entry.key, true)}
            onOpen={(entry) => {
              rememberSyllabusPreview(entry.key, true)
              router.push(entry.href)
            }}
          />
          <TablePagination meta={meta} label="Paginación del historial" onPageChange={setPage} />
        </div>
      )}
    </HistoryPeriodFrame>
  )
}
