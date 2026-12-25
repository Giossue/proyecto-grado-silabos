"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { useEffect, useMemo } from "react"
import { ApiError } from "@/api/client"
import type { HistorySyllabus } from "@/api/syllabi"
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
import { useClientFilter } from "@/composables/useClientFilter"
import { useClientPagination } from "@/composables/useClientPagination"
import { useSelection } from "@/composables/useSelection"
import { useTableSort, type SortColumns } from "@/composables/useTableSort"
import { failedQuery, queryErrorMessage } from "@/lib/queryClient"
import { paths } from "@/lib/routes"
import { teacherHistoryQuery } from "@/queries/teacher"
import { visibleStatusLabel } from "@silabos/shared/lib/syllabusVisibleStatus"

const NO_SYLLABI: HistorySyllabus[] = []

const searchable = (syllabus: HistorySyllabus): string[] => [syllabus.subject]

const SORT_COLUMNS = {
  subject: { label: "Asignatura", value: (syllabus: HistorySyllabus) => syllabus.subject },
  parallel: { label: "Paralelo", value: (syllabus: HistorySyllabus) => syllabus.parallels.join(", ") },
  state: { label: "Estado", value: (syllabus: HistorySyllabus) => visibleStatusLabel(syllabus.estado_visible) },
} satisfies SortColumns<HistorySyllabus>

const careersOf = (syllabi: HistorySyllabus[]): string[] => [...new Set(syllabi.map((syllabus) => syllabus.career))]

/** El código del período es único: sirve de identificador en la dirección. La API ya los envía del más reciente al más antiguo. */
const periodsOf = (syllabi: HistorySyllabus[]): HistoryPeriod[] =>
  [...new Set(syllabi.map((syllabus) => syllabus.period))].map((code) => {
    const own = syllabi.filter((syllabus) => syllabus.period === code)
    const careers = careersOf(own)
    return { id: code, code, starts_on: own[0]!.period_starts_on, ends_on: own[0]!.period_ends_on, syllabi_count: own.length, detail: careers.length === 1 ? careers[0]! : `${careers.length} carreras` }
  })

const entryOf = (syllabus: HistorySyllabus): HistoryEntry => ({
  key: syllabus.id,
  href: paths.teacher.syllabus(syllabus.id),
  subject: syllabus.subject,
  parallels: syllabus.parallels,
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
  const careers = careersOf(all).sort((left, right) => left.localeCompare(right, "es"))
  const filter = useClientFilter(all, searchable, undefined, true)
  const sort = useTableSort(filter.items, SORT_COLUMNS)
  const grouped = useMemo(() => sort.items.toSorted((left, right) => left.career.localeCompare(right.career, "es")), [sort.items])
  const { items: page, meta, setPage } = useClientPagination(grouped, 20, `${filter.criteria}|${sort.criteria}`, true)
  const selection = useSelection()
  const approvedIds = filter.items.flatMap((syllabus) => entryOf(syllabus).approvedId ?? [])
  const unknown = syllabi !== null && all.length === 0

  useEffect(() => {
    if (unknown) router.replace(paths.teacher.history)
  }, [unknown, router])

  return (
    <HistoryPeriodFrame
      title={syllabi === null ? null : `Período ${period}`}
      description={careers.length === 1 ? careers[0] : undefined}
      back={{ href: paths.teacher.history, label: "Volver a los períodos" }}
      loading={syllabi === null && error === null}
    >
      {error ? (
        <LoadErrorState message={error} onRetry={onRetry} />
      ) : syllabi === null ? (
        <LoadingSkeleton columns={3} filters="mobile" selection centered={[2]} badges={[3]} cardLines={2} />
      ) : (
        <div className="flex flex-col gap-4">
          <ClientFilterBar
            filter={filter}
            inputId="teacher-history-search"
            label="Buscar por asignatura"
            placeholder="Buscar por asignatura"
            sort={sort}
            actions={approvedIds.length > 0 || selection.active ? <SelectionToggle active={selection.active} onChange={selection.setActive} /> : null}
          />
          <SyllabusArchiveBar selection={selection} approved={{ total: approvedIds.length, ids: approvedIds }} />
          <SortStatus sort={sort} />
          {(page.length === 0 ? [""] : careersOf(page)).map((career) => (
            <section key={career} aria-label={career || undefined} className="flex flex-col gap-3">
              {careers.length > 1 && career ? <h2 className="font-semibold">{career}</h2> : null}
              <SyllabusHistoryTable
                label={career ? `Sílabos de ${career}` : undefined}
                without={["career", "teacher"]}
                entries={page.filter((syllabus) => syllabus.career === career).map(entryOf)}
                sort={sort}
                selection={selection}
                empty="Ningún sílabo coincide con la búsqueda"
                onLink={(entry) => rememberSyllabusPreview(entry.key, true)}
                onOpen={(entry) => {
                  rememberSyllabusPreview(entry.key, true)
                  router.push(entry.href)
                }}
              />
            </section>
          ))}
          <TablePagination meta={meta} label="Paginación del historial" onPageChange={setPage} />
        </div>
      )}
    </HistoryPeriodFrame>
  )
}
