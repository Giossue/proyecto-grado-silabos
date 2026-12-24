"use client"

import Link from "next/link"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { RefreshingList } from "@/components/domain/RefreshingList"
import { RowSecondary } from "@/components/domain/RowSecondary"
import { TableCardLine } from "@/components/domain/TableCardLine"
import { TablePagination } from "@/components/domain/TablePagination"
import { SortableHead, SortStatus } from "@/components/domain/TableSort"
import { Table, TableBody, TableCell, TableEmpty, TableHeader, TableRow } from "@/components/ui/table"
import { useServerSort, type ServerSortColumns } from "@/composables/useServerSort"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { formatCount } from "@/lib/numberDisplay"
import { queryErrorMessage } from "@/lib/queryClient"
import { paths } from "@/lib/routes"
import { activateRow, clickableRowClass, rowLinkClass } from "@/lib/rowActivation"
import { assistantChatsQuery } from "@/queries/assistantUsage"
import { ChatStateBadge } from "../ChatStateBadge"
import { CostCell, UsageToolbar, UsageTotals } from "../UsageToolbar"
import { useFiltersInAddress, useUsageFilters } from "../useUsageFilters"

const SORT_COLUMNS = {
  teacher: { label: "Docente" },
  subject: { label: "Asignatura" },
  career: { label: "Carrera" },
  period: { label: "Período", type: "date" },
  state: { label: "Estado" },
  questions: { label: "Preguntas", type: "number" },
  cost: { label: "Costo", type: "number" },
  last: { label: "Último uso", type: "date" },
} satisfies ServerSortColumns

export default function AssistantChatsPage() {
  const { router, filters, applied, active, load, write, clear, remove, sortBy, submit } = useUsageFilters(() => ({}))
  const query = useQuery({ ...assistantChatsQuery(applied.page, applied.filters), placeholderData: keepPreviousData })
  const data = query.data ?? null
  const error = queryErrorMessage(query, "No se pudieron cargar los chats del asistente")
  const { q, period, faculty, career, teacher, state } = applied.filters
  useFiltersInAddress(Boolean(query.data) && !query.isPlaceholderData, router, { q, period, faculty, career, teacher, state }, applied.page)
  const sort = useServerSort({ columns: SORT_COLUMNS, value: filters, total: data?.chats.total, onSort: sortBy, onChoose: write })

  return (
    <PageFrame title="Chats del asistente" size="wide" loading={!data && !error}>
      {error ? <LoadErrorState message={error} onRetry={() => void query.refetch()} /> : null}
      {!data && !error ? <LoadingSkeleton columns={8} filters heading="group" cellLines={[1, 2]} badges={[5]} numbers={[6, 7]} cardLines={3} cardFields={2} /> : null}
      {data ? (
        <div className="flex flex-col gap-4">
          <UsageToolbar id="assistant-chats" filters={filters} options={data} active={active} sort={sort} onSubmit={submit} onWrite={write} onRemove={remove} onClear={clear} />
          <UsageTotals totals={data.totals} />
          <SortStatus sort={sort} />
          <RefreshingList busy={query.isPlaceholderData}>
            <Table label="Chats del asistente">
              <TableHeader>
                <TableRow>
                  <SortableHead sort={sort} column="teacher">Docente</SortableHead>
                  <SortableHead sort={sort} column="subject">Asignatura</SortableHead>
                  <SortableHead sort={sort} column="career">Carrera</SortableHead>
                  <SortableHead sort={sort} column="period">Período</SortableHead>
                  <SortableHead sort={sort} column="state">Estado</SortableHead>
                  <SortableHead sort={sort} column="questions" className="text-right">Preguntas</SortableHead>
                  <SortableHead sort={sort} column="cost" className="text-right">Costo</SortableHead>
                  <SortableHead sort={sort} column="last">Último uso</SortableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.chats.data.map((chat) => {
                  const href = paths.admin.assistantChat(chat.id)
                  return (
                    <TableRow key={chat.id} className={clickableRowClass} onClick={(event) => activateRow(event.nativeEvent, () => router.push(href))}>
                      <TableCell>
                        <Link href={href} className={rowLinkClass}>
                          {chat.teacher}
                        </Link>
                        <TableCardLine>
                          {chat.subject} · Paralelo {chat.parallel}
                        </TableCardLine>
                        <TableCardLine>
                          {chat.career} · {chat.period}
                        </TableCardLine>
                        <TableCardLine>
                          <ChatStateBadge chat={chat} />
                        </TableCardLine>
                      </TableCell>
                      <TableCell data-card-hide="true">
                        {chat.subject}
                        <RowSecondary>Paralelo {chat.parallel}</RowSecondary>
                      </TableCell>
                      <TableCell data-card-hide="true">{chat.career}</TableCell>
                      <TableCell data-card-hide="true">{chat.period}</TableCell>
                      <TableCell data-card-hide="true">
                        <ChatStateBadge chat={chat} />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatCount(chat.questions)}</TableCell>
                      <CostCell usd={chat.cost_usd} />
                      <TableCell data-card-hide="true">{formatDateDisplay(chat.last_at)}</TableCell>
                    </TableRow>
                  )
                })}
                {data.chats.data.length === 0 ? <TableEmpty colSpan={8}>No hay chats del asistente con estos filtros</TableEmpty> : null}
              </TableBody>
            </Table>
          </RefreshingList>
          <TablePagination meta={data.chats} label="Paginación de los chats del asistente" onPageChange={(page) => void load(page)} />
        </div>
      ) : null}
    </PageFrame>
  )
}
