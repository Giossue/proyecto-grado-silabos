"use client"

import { useRouter } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { useEffect } from "react"
import { ApiError } from "@/api/client"
import type { HistorySyllabus } from "@/api/syllabi"
import { appliedFilter } from "@/components/domain/AppliedFilters"
import { ClientFilterBar } from "@/components/domain/ClientFilterBar"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { SelectionToggle } from "@/components/domain/SelectionToggle"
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
  period: { matches: (syllabus, value) => syllabus.period === value },
  career: { matches: (syllabus, value) => syllabus.career === value },
}

const SORT_COLUMNS = {
  period: { label: "Período", type: "date", value: (syllabus: HistorySyllabus) => syllabus.period_ends_on },
  subject: { label: "Asignatura", value: (syllabus: HistorySyllabus) => syllabus.subject },
  parallel: { label: "Paralelo", value: (syllabus: HistorySyllabus) => syllabus.parallels.join(", ") },
  career: { label: "Carrera", value: (syllabus: HistorySyllabus) => syllabus.career },
  state: { label: "Estado", value: (syllabus: HistorySyllabus) => visibleStatusLabel(syllabus.estado_visible) },
} satisfies SortColumns<HistorySyllabus>

const optionsOf = (values: string[]): { value: string; label: string }[] => [...new Set(values)].map((value) => ({ value, label: value }))

const entryOf = (syllabus: HistorySyllabus): HistoryEntry => ({
  key: syllabus.id,
  href: paths.teacher.syllabus(syllabus.id),
  period: syllabus.period,
  subject: syllabus.subject,
  parallels: syllabus.parallels,
  career: syllabus.career,
  status: syllabus.estado_visible,
  approvedId: syllabus.state === "aprobado" ? syllabus.id : null,
})

const CHOICES = [
  { key: "period", label: "Período", all: "Todos los períodos" },
  { key: "career", label: "Carrera", all: "Todas las carreras" },
] as const

export default function TeacherHistoryPage() {
  const router = useRouter()
  const query = useQuery(teacherHistoryQuery())
  const syllabi = query.data?.syllabi ?? null
  const failed = failedQuery(query)
  const status = failed && query.error instanceof ApiError ? query.error.status : null
  const error = status === 401 ? null : queryErrorMessage(query, "No se pudo cargar su historial")
  const loading = syllabi === null && error === null
  const all = syllabi ?? NO_SYLLABI
  const filter = useClientFilter(all, searchable, FILTERS, true)
  const sort = useTableSort(filter.items, SORT_COLUMNS)
  const { items: page, meta, setPage } = useClientPagination(sort.items, 20, `${filter.criteria}|${sort.criteria}`, true)
  const selection = useSelection()
  const approvedIds = filter.items.flatMap((syllabus) => entryOf(syllabus).approvedId ?? [])
  const options = { period: optionsOf(all.map((syllabus) => syllabus.period)), career: optionsOf(all.map((syllabus) => syllabus.career)) }

  useEffect(() => {
    if (status === 401) router.replace(paths.login)
  }, [router, status])

  return (
    <PageFrame title="Historial" size="wide" loading={loading}>
      {error ? (
        <LoadErrorState message={error} onRetry={() => void query.refetch()} />
      ) : loading ? (
        <LoadingSkeleton columns={5} filters selection centered={[3]} badges={[5]} cardLines={3} />
      ) : (
        <div className="flex flex-col gap-4">
          <ClientFilterBar
            filter={filter}
            inputId="teacher-history-search"
            label="Buscar por asignatura"
            placeholder="Buscar por asignatura"
            sort={sort}
            applied={CHOICES.flatMap(({ key, label }) => appliedFilter(filter.values[key], options[key], () => filter.setValue(key, "all"), label))}
            actions={approvedIds.length > 0 || selection.active ? <SelectionToggle active={selection.active} onChange={selection.setActive} /> : null}
            filters={CHOICES.map(({ key, label, all: placeholder }) => (
              <Field key={key}>
                <FieldLabel htmlFor={`teacher-history-${key}`} className="sr-only">
                  {label}
                </FieldLabel>
                <Select value={filter.values[key]} onValueChange={(value) => filter.setValue(key, value)}>
                  <SelectTrigger id={`teacher-history-${key}`}>
                    <SelectValue placeholder={placeholder} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="all">{placeholder}</SelectItem>
                      {options[key].map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            ))}
          />
          <SyllabusArchiveBar selection={selection} approved={{ total: approvedIds.length, ids: approvedIds }} />
          <SortStatus sort={sort} />
          <SyllabusHistoryTable
            without="teacher"
            entries={page.map(entryOf)}
            sort={sort}
            selection={selection}
            empty={filter.active ? "Ningún sílabo coincide con los filtros" : "No tiene sílabos de períodos anteriores"}
            onLink={(entry) => rememberSyllabusPreview(entry.key, true)}
            onOpen={(entry) => {
              rememberSyllabusPreview(entry.key, true)
              router.push(entry.href)
            }}
          />
          <TablePagination meta={meta} label="Paginación del historial" onPageChange={setPage} />
        </div>
      )}
    </PageFrame>
  )
}
