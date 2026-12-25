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
import { careersText, facultyName, HistoryCareers, HistoryTrail, type HistoryCareer } from "@/components/domain/syllabus/HistoryCareers"
import { HistoryPeriodFrame, HistoryPeriods, type HistoryPeriod } from "@/components/domain/syllabus/HistoryPeriods"
import { SyllabusArchiveBar } from "@/components/domain/syllabus/SyllabusArchiveBar"
import { SyllabusHistoryTable, type HistoryEntry } from "@/components/domain/syllabus/SyllabusHistoryTable"
import { rememberSyllabusPreview } from "@/components/domain/syllabus/syllabusPreview"
import { TablePagination } from "@/components/domain/TablePagination"
import { SortStatus } from "@/components/domain/TableSort"
import { normalizeSearch, useClientFilter } from "@/composables/useClientFilter"
import { useClientPagination } from "@/composables/useClientPagination"
import { useSelection } from "@/composables/useSelection"
import { useTableSort, type SortColumns } from "@/composables/useTableSort"
import { failedQuery, queryErrorMessage } from "@/lib/queryClient"
import { paths } from "@/lib/routes"
import { teacherHistoryQuery } from "@/queries/teacher"
import { visibleStatusLabel } from "@silabos/shared/lib/syllabusVisibleStatus"

const NO_SYLLABI: HistorySyllabus[] = []

const searchable = (syllabus: HistorySyllabus): (string | null)[] => [syllabus.subject, syllabus.career, syllabus.faculty]

const SORT_COLUMNS = {
  subject: { label: "Asignatura", value: (syllabus: HistorySyllabus) => syllabus.subject },
  parallel: { label: "Paralelo", value: (syllabus: HistorySyllabus) => syllabus.parallels.join(", ") },
  career: { label: "Carrera", value: (syllabus: HistorySyllabus) => syllabus.career },
  state: { label: "Estado", value: (syllabus: HistorySyllabus) => visibleStatusLabel(syllabus.estado_visible) },
} satisfies SortColumns<HistorySyllabus>

/** Las carreras de esos sílabos, por facultad y nombre. El nombre identifica a la carrera: la API lo distingue si se repite. */
const careersOf = (syllabi: HistorySyllabus[]): HistoryCareer[] =>
  [...new Set(syllabi.map((syllabus) => syllabus.career))]
    .map((name) => {
      const own = syllabi.filter((syllabus) => syllabus.career === name)
      return { id: name, name, faculty: own[0]!.faculty, syllabi_count: own.length }
    })
    .sort((left, right) => facultyName(left.faculty).localeCompare(facultyName(right.faculty), "es") || left.name.localeCompare(right.name, "es"))

const address = (period: string, career = ""): string => `${paths.teacher.history}?${new URLSearchParams({ period, ...(career ? { career } : {}) })}`

/** El código del período es único: sirve de identificador en la dirección. La API ya los envía del más reciente al más antiguo. */
const periodsOf = (syllabi: HistorySyllabus[]): HistoryPeriod[] =>
  [...new Set(syllabi.map((syllabus) => syllabus.period))].map((code) => {
    const own = syllabi.filter((syllabus) => syllabus.period === code)
    const careers = careersOf(own)
    return { id: code, code, starts_on: own[0]!.period_starts_on, ends_on: own[0]!.period_ends_on, syllabi_count: own.length, detail: careers.length === 1 ? careers[0]!.name : careersText(careers.length) }
  })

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
  const params = useSearchParams()
  const period = params.get("period")
  const career = params.get("career") ?? ""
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
  return <PeriodSyllabi key={`${period}/${career}`} period={period} career={career} syllabi={syllabi} error={error} onRetry={retry} />
}

type PeriodSyllabiProps = { period: string; career: string; syllabi: HistorySyllabus[] | null; error: string | null; onRetry: () => void }

/** Un período del docente: directo a su tabla o, si dicta en varias carreras, primero las tarjetas de sus facultades. */
function PeriodSyllabi({ period, career, syllabi, error, onRetry }: PeriodSyllabiProps) {
  const router = useRouter()
  const inPeriod = useMemo(() => (syllabi ?? NO_SYLLABI).filter((syllabus) => syllabus.period === period), [syllabi, period])
  const all = useMemo(() => (career === "" ? inPeriod : inPeriod.filter((syllabus) => syllabus.career === career)), [inPeriod, career])
  const careers = useMemo(() => careersOf(inPeriod), [inPeriod])
  const several = careers.length > 1
  const chosen = several ? careers.find(({ name }) => name === career) : careers[0]
  const filter = useClientFilter(all, searchable, undefined, true)
  const sort = useTableSort(filter.items, SORT_COLUMNS)
  const { items: page, meta, setPage } = useClientPagination(sort.items, 20, `${filter.criteria}|${sort.criteria}`, true)
  const selection = useSelection()
  const approvedIds = filter.items.flatMap((syllabus) => entryOf(syllabus).approvedId ?? [])
  const search = normalizeSearch(filter.search.trim())
  const browsing = several && career === "" && search === ""
  const found = several && career === "" && search !== "" ? careers.filter(({ name, faculty }) => normalizeSearch(`${name} ${faculty ?? ""}`).includes(search)) : []
  const placeholder = several && career === "" ? "Buscar carrera o asignatura" : "Buscar por asignatura"
  const unknown = syllabi !== null && all.length === 0
  const title = `Período ${period}`

  useEffect(() => {
    if (unknown) router.replace(paths.teacher.history)
  }, [unknown, router])

  return (
    <HistoryPeriodFrame
      title={syllabi === null ? null : career === "" ? title : (chosen?.name ?? title)}
      description={chosen ? <HistoryTrail parts={career === "" ? [facultyName(chosen.faculty), chosen.name] : [period, facultyName(chosen.faculty)]} /> : undefined}
      back={several && career !== "" ? { href: address(period), label: "Volver a las facultades" } : { href: paths.teacher.history, label: "Volver a los períodos" }}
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
            label={placeholder}
            placeholder={placeholder}
            sort={browsing ? undefined : sort}
            actions={!browsing && (approvedIds.length > 0 || selection.active) ? <SelectionToggle active={selection.active} onChange={selection.setActive} /> : null}
          />
          {browsing ? (
            <HistoryCareers careers={careers} address={({ id }) => address(period, id)} />
          ) : (
            <>
              {found.length === 0 ? null : <HistoryCareers careers={found} address={({ id }) => address(period, id)} />}
              <SyllabusArchiveBar selection={selection} approved={{ total: approvedIds.length, ids: approvedIds }} />
              <SortStatus sort={sort} />
              <SyllabusHistoryTable
                without={several && career === "" ? ["teacher"] : ["career", "teacher"]}
                entries={page.map(entryOf)}
                sort={sort}
                selection={selection}
                empty="Ningún sílabo coincide con la búsqueda"
                onLink={(entry) => rememberSyllabusPreview(entry.key, true)}
                onOpen={(entry) => {
                  rememberSyllabusPreview(entry.key, true)
                  router.push(entry.href)
                }}
              />
              <TablePagination meta={meta} label="Paginación del historial" onPageChange={setPage} />
            </>
          )}
        </div>
      )}
    </HistoryPeriodFrame>
  )
}
