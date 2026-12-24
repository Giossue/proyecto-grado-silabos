"use client"

import Link from "next/link"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { spendingGroupFrom, SPENDING_GROUPS, type SpendingGroup } from "@silabos/shared/schemas/assistantUsage"
import type { AssistantSpendingItem } from "@/api/assistantUsage"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { RefreshingList } from "@/components/domain/RefreshingList"
import { TableCardLine } from "@/components/domain/TableCardLine"
import { TablePagination } from "@/components/domain/TablePagination"
import { SortableHead, SortStatus } from "@/components/domain/TableSort"
import { Field, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableEmpty, TableHeader, TableRow } from "@/components/ui/table"
import { useServerSort, type ServerSortColumns } from "@/composables/useServerSort"
import { counted, formatCount, formatDollars } from "@/lib/numberDisplay"
import { queryErrorMessage } from "@/lib/queryClient"
import { paths } from "@/lib/routes"
import { activateRow, clickableRowClass, rowLinkClass } from "@/lib/rowActivation"
import { assistantSpendingQuery } from "@/queries/assistantUsage"
import { UsageToolbar, UsageTotals } from "../UsageToolbar"
import { useFiltersInAddress, useUsageFilters } from "../useUsageFilters"

const GROUP_LABELS: Record<SpendingGroup, string> = { periodo: "Período", facultad: "Facultad", carrera: "Carrera", docente: "Docente", modelo: "Modelo" }
const GROUP_FILTERS: Partial<Record<SpendingGroup, string>> = { periodo: "period", facultad: "faculty", carrera: "career" }

const SORT_COLUMNS = {
  name: { label: "Nombre" },
  chats: { label: "Chats", type: "number" },
  questions: { label: "Preguntas", type: "number" },
  average: { label: "Costo por pregunta", type: "number" },
  cost: { label: "Costo", type: "number" },
} satisfies ServerSortColumns

export default function AssistantSpendingPage() {
  const { router, filters, applied, active, load, change, write, clear, remove, sortBy, submit } = useUsageFilters((query) => ({ group: spendingGroupFrom(query.group) as string }))
  const query = useQuery({ ...assistantSpendingQuery(applied.page, applied.filters), placeholderData: keepPreviousData })
  const data = query.data ?? null
  const error = queryErrorMessage(query, "No se pudo cargar el gasto del asistente")
  const { q, period, faculty, career, group } = applied.filters
  useFiltersInAddress(Boolean(query.data) && !query.isPlaceholderData, router, { q, period, faculty, career, group: group === "carrera" ? "" : group }, applied.page)
  const sort = useServerSort({ columns: SORT_COLUMNS, value: filters, total: data?.spending.total, onSort: sortBy, onChoose: write })

  const chatsOf = (item: AssistantSpendingItem): string | null => {
    if (!data || item.id === null || data.group === "modelo") return null
    const next = new URLSearchParams(Object.entries({ q, period, faculty, career }).filter(([, value]) => value !== "" && value !== "all"))
    const key = GROUP_FILTERS[data.group]
    if (key) next.set(key, item.id)
    else next.set("q", item.name)
    return `${paths.admin.assistantChats}?${next}`
  }

  return (
    <PageFrame title="Gasto del asistente" size="wide" loading={!data && !error}>
      {error ? <LoadErrorState message={error} onRetry={() => void query.refetch()} /> : null}
      {!data && !error ? <LoadingSkeleton columns={5} filters cardFields={2} /> : null}
      {data ? (
        <div className="flex flex-col gap-4">
          <UsageToolbar
            id="assistant-spending"
            filters={filters}
            options={data}
            active={active}
            sort={sort}
            onSubmit={submit}
            onWrite={write}
            onRemove={remove}
            onClear={clear}
            actions={
              <Field className="lg:w-auto" data-tour="assistant-group">
                <FieldLabel htmlFor="assistant-spending-group" className="sr-only">
                  Ver el gasto por
                </FieldLabel>
                <Select value={filters.group} onValueChange={(next) => change({ group: next, sort: "", dir: "" })}>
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
          <UsageTotals totals={data.totals}>
            {data.cards.documents > 0 ? (
              <span className="text-muted-foreground">
                {data.cards.documents === 1 ? "La ficha de 1 documento de apoyo costó" : `Las fichas de ${formatCount(data.cards.documents)} documentos de apoyo costaron`} {formatDollars(data.cards.cost_usd)}
              </span>
            ) : null}
          </UsageTotals>
          <SortStatus sort={sort} />
          <RefreshingList busy={query.isPlaceholderData}>
            <Table label="Gasto del asistente">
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
                  const href = chatsOf(item)
                  return (
                    <TableRow key={item.id ?? "none"} {...(href ? { className: clickableRowClass, onClick: (event) => activateRow(event.nativeEvent, () => router.push(href)) } : {})}>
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
                      <TableCell className="text-right tabular-nums" data-card-hide="true">{formatCount(item.chats)}</TableCell>
                      <TableCell className="text-right tabular-nums" data-card-hide="true">{formatCount(item.questions)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatDollars(item.average_usd)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatDollars(item.cost_usd)}</TableCell>
                    </TableRow>
                  )
                })}
                {data.spending.data.length === 0 ? <TableEmpty colSpan={5}>Nadie ha usado el asistente con estos filtros</TableEmpty> : null}
              </TableBody>
            </Table>
          </RefreshingList>
          <TablePagination meta={data.spending} label="Paginación del gasto del asistente" onPageChange={(page) => void load(page)} />
        </div>
      ) : null}
    </PageFrame>
  )
}
