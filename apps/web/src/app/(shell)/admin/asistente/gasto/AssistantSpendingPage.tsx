"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { DEFAULT_SPENDING_GROUP, DEFAULT_SPENDING_RANGE, spendingGroupFrom, spendingRangeFrom, SPENDING_GROUPS, SPENDING_RANGES, type SpendingGroup, type SpendingRange } from "@silabos/shared/schemas/assistantUsage"
import type { AssistantSpendingItem } from "@/api/assistantUsage"
import { ColumnsMenu } from "@/components/domain/ColumnsMenu"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { PageFrame } from "@/components/domain/PageFrame"
import { RefreshingList } from "@/components/domain/RefreshingList"
import { TableCardLine } from "@/components/domain/TableCardLine"
import { TablePagination } from "@/components/domain/TablePagination"
import { SortableHead, SortSelect, SortStatus } from "@/components/domain/TableSort"
import { Field, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableEmpty, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { NO_SORT, useServerSort, type ServerSortColumns, type ServerSortState } from "@/composables/useServerSort"
import { counted, formatCount } from "@/lib/numberDisplay"
import { queryErrorMessage } from "@/lib/queryClient"
import { paths } from "@/lib/routes"
import { queryOf, queryPage } from "@/lib/urlFilters"
import { activateRow, clickableRowClass, rowLinkClass } from "@/lib/rowActivation"
import { assistantBalanceQuery, assistantSpendingQuery, assistantSpendingSummaryQuery } from "@/queries/assistantUsage"
import { useFiltersInAddress } from "../useUsageFilters"
import { SpendingBars, type SpendingBar } from "./SpendingBars"
import { SpendingChart } from "./SpendingChart"
import { colorOf, formatIn, formatSpent, moneyUnitFor } from "./spendingDisplay"
import { SpendingSkeleton } from "./SpendingSkeleton"
import { SpendingTiles } from "./SpendingTiles"

const GROUP_LABELS: Record<SpendingGroup, string> = { carrera: "Carrera", facultad: "Facultad", periodo: "Período", docente: "Persona", modelo: "Modelo" }
const GROUP_FILTERS: Partial<Record<SpendingGroup, string>> = { periodo: "period", facultad: "faculty", carrera: "career", docente: "teacher" }
const RANGE_LABELS: Record<SpendingRange, string> = { "7": "7 días", "30": "30 días", "90": "90 días", todo: "Todo" }
const TOP = 5

const SORT_COLUMNS = {
  name: { label: "Nombre" },
  chats: { label: "Chats", type: "number" },
  questions: { label: "Preguntas", type: "number" },
  average: { label: "Costo por pregunta", type: "number" },
  cost: { label: "Costo", type: "number" },
} satisfies ServerSortColumns

const NoValue = () => <span className="text-muted-foreground">—</span>
const largestOf = (values: (number | null)[]): number => Math.max(0, ...values.map((value) => value ?? 0))

type View = { page: number; range: SpendingRange; group: SpendingGroup } & ServerSortState

export default function AssistantSpendingPage() {
  const router = useRouter()
  const given = queryOf(useSearchParams())
  const [view, setView] = useState((): View => ({ page: queryPage(given.page), range: spendingRangeFrom(given.range), group: spendingGroupFrom(given.group), ...NO_SORT }))
  const change = (next: Partial<View>): void => setView((current) => ({ ...current, page: 1, ...next }))
  const { page, range, group, sort: sortedBy, dir } = view
  const summaryQuery = useQuery({ ...assistantSpendingSummaryQuery(range), placeholderData: keepPreviousData })
  const query = useQuery({ ...assistantSpendingQuery(page, { range, group, sort: sortedBy, dir }), placeholderData: keepPreviousData })
  const topQuery = useQuery({ ...assistantSpendingQuery(1, { range, group, ...NO_SORT }), placeholderData: keepPreviousData })
  const balance = useQuery(assistantBalanceQuery()).data
  const data = query.data ?? null
  const summary = summaryQuery.data ?? null
  const top = topQuery.data ?? null
  const ready = data !== null && summary !== null && top !== null
  const error = [summaryQuery, query, topQuery].map((each) => queryErrorMessage(each, "No se pudo cargar el gasto del asistente")).find(Boolean) ?? null
  useFiltersInAddress(ready && !query.isPlaceholderData, router, { group: group === DEFAULT_SPENDING_GROUP ? "" : group, range: range === DEFAULT_SPENDING_RANGE ? "" : range }, page)
  const sort = useServerSort({ columns: SORT_COLUMNS, value: { sort: sortedBy, dir }, total: data?.spending.total, onSort: change })

  const chatsOf = (item: AssistantSpendingItem, shownGroup: SpendingGroup): string | null => {
    const key = GROUP_FILTERS[shownGroup]
    return !key || item.id === null || item.chats === 0 ? null : `${paths.admin.assistantChats}?${new URLSearchParams({ [key]: item.id })}`
  }

  const useBars: SpendingBar[] = (summary?.uses ?? []).map(({ use, name, times, average_usd, cost_usd }) => ({
    key: use,
    name,
    usd: cost_usd,
    color: colorOf(use),
    note: `${counted(times, "vez", "veces")}${average_usd === null ? "" : ` · ${formatSpent(average_usd)} cada una`}`,
  }))
  const topBars: SpendingBar[] = (top?.spending.data ?? []).slice(0, TOP).map((item) => ({ key: `${item.id ?? ""}:${item.name}`, name: item.name, usd: item.cost_usd ?? 0, color: "var(--chart-1)", href: chatsOf(item, top!.group) }))
  const others = (top?.spending.total ?? 0) - topBars.length
  const averageUnit = moneyUnitFor(largestOf((data?.spending.data ?? []).map(({ average_usd }) => average_usd)))
  const costUnit = moneyUnitFor(largestOf((data?.spending.data ?? []).map(({ cost_usd }) => cost_usd)))

  return (
    <PageFrame
      title="Gasto del asistente"
      size="wide"
      loading={!ready && !error}
      actions={
        <Tabs value={range} onValueChange={(next) => change({ range: spendingRangeFrom(next) })} data-tour="spending-range">
          <TabsList className="justify-start" aria-label="Días">
            {SPENDING_RANGES.map((option) => (
              <TabsTrigger key={option} value={option} className="px-2 sm:px-3">
                {RANGE_LABELS[option]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      }
    >
      {error ? <LoadErrorState message={error} onRetry={() => [summaryQuery, query, topQuery].forEach((each) => void each.refetch())} /> : null}
      {!ready && !error ? <SpendingSkeleton /> : null}
      {ready && !error ? (
        <div className="flex flex-col gap-4">
          <RefreshingList busy={summaryQuery.isPlaceholderData}>
            <div className="flex flex-col gap-4">
              <SpendingTiles summary={summary} balance={balance} />
              <SpendingChart unit={summary.unit} uses={summary.uses} series={summary.series} />
              <div className="grid gap-4 lg:grid-cols-2">
                <SpendingBars title="En qué se va" bars={useBars} empty="No hay gasto en estos días" swatches data-tour="spending-uses" />
                <SpendingBars
                  title="Quién gasta más"
                  bars={topBars}
                  empty="No hay gasto en estos días"
                  footer={others > 0 ? `Y ${others} más en el detalle` : undefined}
                  data-tour="assistant-group"
                  action={
                    <Field className="w-auto">
                      <FieldLabel htmlFor="assistant-spending-group" className="sr-only">
                        Ver el gasto por
                      </FieldLabel>
                      <Select value={group} onValueChange={(next) => change({ group: spendingGroupFrom(next), ...NO_SORT })}>
                        <SelectTrigger id="assistant-spending-group">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {SPENDING_GROUPS.map((option) => (
                              <SelectItem key={option} value={option}>
                                Por {GROUP_LABELS[option].toLowerCase()}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>
                  }
                />
              </div>
            </div>
          </RefreshingList>
          <section aria-labelledby="spending-detail" className="flex flex-col gap-3 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="spending-detail" className="text-lg font-semibold">
                Detalle por {GROUP_LABELS[data.group].toLowerCase()}
              </h2>
              <div className="flex flex-wrap items-center gap-3">
                <SortSelect sort={sort} inputId="assistant-spending-sort" />
                <ColumnsMenu />
              </div>
            </div>
            <SortStatus sort={sort} />
            <RefreshingList busy={query.isPlaceholderData}>
              <Table label={`Gasto por ${GROUP_LABELS[data.group].toLowerCase()}`}>
                <TableHeader>
                  <TableRow>
                    <SortableHead sort={sort} column="name">{GROUP_LABELS[data.group]}</SortableHead>
                    <SortableHead sort={sort} column="chats" className="text-right">Chats</SortableHead>
                    <SortableHead sort={sort} column="questions" className="text-right">Preguntas</SortableHead>
                    <SortableHead sort={sort} column="average" className="text-right">Costo por pregunta</SortableHead>
                    <SortableHead sort={sort} column="cost" className="text-right">Costo</SortableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.spending.data.map((item) => {
                    const href = chatsOf(item, data.group)
                    return (
                      <TableRow key={`${item.id ?? ""}:${item.name}`} {...(href ? { className: clickableRowClass, onClick: (event) => activateRow(event.nativeEvent, () => router.push(href)) } : {})}>
                        <TableCell>
                          {href ? (
                            <Link href={href} className={rowLinkClass}>
                              {item.name}
                            </Link>
                          ) : (
                            item.name
                          )}
                          <TableCardLine>{counted(item.questions, "pregunta", "preguntas")}</TableCardLine>
                        </TableCell>
                        <TableCell className="text-right tabular-nums" data-card-hide="true">{item.chats === 0 ? <NoValue /> : formatCount(item.chats)}</TableCell>
                        <TableCell className="text-right tabular-nums" data-card-hide="true">{item.questions === 0 ? <NoValue /> : formatCount(item.questions)}</TableCell>
                        <TableCell className="text-right whitespace-nowrap tabular-nums">{item.average_usd === null ? <NoValue /> : formatIn(item.average_usd, averageUnit)}</TableCell>
                        <TableCell className="text-right whitespace-nowrap tabular-nums">{formatIn(item.cost_usd ?? 0, costUnit)}</TableCell>
                      </TableRow>
                    )
                  })}
                  {data.spending.data.length === 0 ? <TableEmpty colSpan={5}>No hay gasto en estos días</TableEmpty> : null}
                </TableBody>
              </Table>
            </RefreshingList>
            <TablePagination meta={data.spending} label="Paginación del gasto del asistente" onPageChange={(next) => change({ page: next })} />
          </section>
        </div>
      ) : null}
    </PageFrame>
  )
}
