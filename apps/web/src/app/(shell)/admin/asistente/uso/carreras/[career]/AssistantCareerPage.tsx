"use client"

import { ArrowLeft, BookOpenCheck, ChartNoAxesColumn, FileText, UsersRound } from "lucide-react"
import Link from "next/link"
import { useParams, useSearchParams } from "next/navigation"
import { useMemo, useState, type ReactNode } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { DEFAULT_SPENDING_RANGE, spendingRangeFrom } from "@silabos/shared/schemas/assistantUsage"
import type { AssistantCareerSummary, AssistantCareerUsage } from "@/api/assistantUsage"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { RefreshingList } from "@/components/domain/RefreshingList"
import { ScreenSwitcher, type SwitchableScreen } from "@/components/domain/ScreenSwitcher"
import { Button } from "@/components/ui/button"
import { useMissingPage } from "@/composables/useMissingPage"
import { counted, formatCount } from "@/lib/numberDisplay"
import { missingRecord, queryErrorMessage } from "@/lib/queryClient"
import { paths } from "@/lib/routes"
import { mergeUrlParams } from "@/lib/urlFilters"
import { assistantCareerQuery, assistantCareerSummaryQuery } from "@/queries/assistantUsage"
import { RangeTabs } from "../../../gasto/RangeTabs"
import { SpendingBars } from "../../../gasto/SpendingBars"
import { SpendingChart } from "../../../gasto/SpendingChart"
import { barsOf, formatSpent } from "../../../gasto/spendingDisplay"
import { SpendingSkeleton } from "../../../gasto/SpendingSkeleton"
import { comparison, DocumentsTile, QuestionsTile, Tile } from "../../../gasto/SpendingTiles"
import { INSTITUTIONAL, INSTITUTIONAL_NAME } from "../../usageRows"
import { DocumentsTable, SubjectsTable, TeachersTable } from "./CareerTables"

export type AssistantCareerView = "summary" | "teachers" | "subjects" | "documents"

const TITLES: Record<Exclude<AssistantCareerView, "summary">, string> = { teachers: "Docentes", subjects: "Materias", documents: "Documentos procesados" }

const screensOf = (code: string): SwitchableScreen<AssistantCareerView>[] => {
  const all: SwitchableScreen<AssistantCareerView>[] = [
    { value: "summary", label: "Resumen", icon: ChartNoAxesColumn, href: paths.admin.assistantCareer(code) },
    { value: "teachers", label: "Docentes", icon: UsersRound, href: paths.admin.assistantCareerTeachers(code) },
    { value: "subjects", label: "Materias", icon: BookOpenCheck, href: paths.admin.assistantCareerSubjects(code) },
    { value: "documents", label: "Documentos", icon: FileText, href: paths.admin.assistantCareerDocuments(code) },
  ]
  return code.toLowerCase() === INSTITUTIONAL ? all.filter(({ value }) => value === "summary" || value === "documents") : all
}

type FrameProps = { code: string; view: AssistantCareerView; title: string; loading: boolean; actions?: ReactNode; children: ReactNode }

function CareerFrame({ code, view, title, loading, actions, children }: FrameProps) {
  return (
    <PageFrame
      title={title}
      size="medium"
      loading={loading}
      actions={actions}
      eyebrow={
        <Button asChild variant="link" className="h-auto px-0">
          <Link href={paths.admin.assistantUsage}>
            <ArrowLeft aria-hidden="true" />
            Volver a las carreras
          </Link>
        </Button>
      }
      switcher={<ScreenSwitcher label="Uso de la carrera" screens={screensOf(code)} current={view} />}
    >
      {children}
    </PageFrame>
  )
}

const nameOf = (data: AssistantCareerUsage | AssistantCareerSummary | null): string => (data === null ? "" : (data.career?.name ?? INSTITUTIONAL_NAME))

function TeachersTile({ totals: { teachers, questions } }: { totals: AssistantCareerSummary["summary"]["totals"] }) {
  return (
    <Tile label="Docentes activos" value={formatCount(teachers)}>
      {teachers === 0 ? "Sin uso registrado" : `${counted(Math.round(questions / teachers), "pregunta", "preguntas")} por docente`}
    </Tile>
  )
}

function SummaryView({ code }: { code: string }) {
  const params = useSearchParams()
  const [range, setRange] = useState(() => spendingRangeFrom(params.get("range")))
  const query = useQuery({ ...assistantCareerSummaryQuery(code, range), placeholderData: keepPreviousData })
  useMissingPage(missingRecord(query))
  const data = query.data ?? null
  const error = queryErrorMessage(query, "No se pudo cargar el uso de la carrera")
  const teacherHref = (id: string): string => `${paths.admin.assistantTeacher(id)}?${new URLSearchParams({ carrera: code })}`

  const choose = (next: typeof range): void => {
    setRange(next)
    mergeUrlParams({ range: next === DEFAULT_SPENDING_RANGE ? "" : next })
  }

  return (
    <CareerFrame code={code} view="summary" title={data ? nameOf(data) : "Uso de la carrera"} loading={!data && !error} actions={<RangeTabs value={range} onChange={choose} />}>
      {error ? <LoadErrorState message={error} onRetry={() => void query.refetch()} /> : null}
      {!data && !error ? <SpendingSkeleton detail={false} /> : null}
      {data && !error ? (
        <RefreshingList busy={query.isPlaceholderData}>
          <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" data-tour="spending-tiles">
              <Tile label="Gasto" value={formatSpent(data.summary.totals.cost_usd)}>
                {comparison(data.summary)}
              </Tile>
              {data.career === null ? null : (
                <>
                  <TeachersTile totals={data.summary.totals} />
                  <QuestionsTile summary={data.summary} />
                </>
              )}
              <DocumentsTile summary={data.summary} />
            </div>
            <SpendingChart unit={data.summary.unit} uses={data.summary.uses} series={data.summary.series} />
            <div className="grid gap-4 lg:grid-cols-2">
              <SpendingBars title="Gasto por uso" bars={barsOf(data.summary.uses)} empty="Sin gasto registrado" swatches data-tour="spending-uses" />
              <SpendingBars
                title="Mayor gasto"
                empty="Sin gasto registrado"
                bars={data.people.map(({ id, name, chats, cost_usd }) => ({ key: id ?? name, name, usd: cost_usd, color: "var(--chart-1)", href: id !== null && chats > 0 ? teacherHref(id) : null }))}
              />
            </div>
          </div>
        </RefreshingList>
      ) : null}
    </CareerFrame>
  )
}

function ListView({ code, view }: { code: string; view: Exclude<AssistantCareerView, "summary"> }) {
  const query = useQuery(assistantCareerQuery(code))
  useMissingPage(missingRecord(query))
  const data = query.data ?? null
  const error = queryErrorMessage(query, "No se pudo cargar el uso de la carrera")
  const title = useMemo(() => (data ? `${TITLES[view]} · ${nameOf(data)}` : TITLES[view]), [data, view])

  return (
    <CareerFrame code={code} view={view} title={title} loading={false}>
      {error ? <LoadErrorState message={error} onRetry={() => void query.refetch()} /> : null}
      {!data && !error ? <LoadingSkeleton columns={view === "documents" ? 4 : view === "teachers" ? 5 : 6} filters={false} centered={view === "documents" ? [] : view === "teachers" ? [2, 3] : [2, 4]} numbers={[view === "subjects" ? 5 : 4]} cardLines={view === "subjects" ? 2 : 1} cardFields={2} /> : null}
      {data && !error ? view === "teachers" ? <TeachersTable code={code} threads={data.threads} /> : view === "subjects" ? <SubjectsTable code={code} threads={data.threads} /> : <DocumentsTable documents={data.documents} /> : null}
    </CareerFrame>
  )
}

export default function AssistantCareerPage({ view }: { view: AssistantCareerView }) {
  const code = String(useParams<{ career?: string }>()?.career ?? "")
  const decoded = decodeURIComponent(code)
  return view === "summary" ? <SummaryView key={decoded} code={decoded} /> : <ListView key={`${decoded}:${view}`} code={decoded} view={view} />
}
