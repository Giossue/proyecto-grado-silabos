"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useMemo, useState } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import type { AssistantCareerRow } from "@/api/assistantUsage"
import { appliedFilter } from "@/components/domain/AppliedFilters"
import { ClientFilterBar } from "@/components/domain/ClientFilterBar"
import { EmptyState } from "@/components/domain/EmptyState"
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
import { useClientFilter, type ClientFilterDefinition } from "@/composables/useClientFilter"
import { useClientPagination } from "@/composables/useClientPagination"
import { useTableSort, type SortColumns } from "@/composables/useTableSort"
import { queryErrorMessage } from "@/lib/queryClient"
import { activateRow, clickableRowClass, rowLinkClass } from "@/lib/rowActivation"
import { paths } from "@/lib/routes"
import { mergeUrlParams } from "@/lib/urlFilters"
import { assistantUsageQuery } from "@/queries/assistantUsage"
import { costDecimalsOf, CountCell, MoneyCell, NoValue, shortDate } from "./cells"
import { INSTITUTIONAL, INSTITUTIONAL_NAME } from "./usageRows"

const ALL = "all"
const NO_CAREERS: AssistantCareerRow[] = []

const nameOf = (row: AssistantCareerRow): string => row.name ?? INSTITUTIONAL_NAME
const searchable = (row: AssistantCareerRow): string[] => [nameOf(row)]
const FILTERS: Record<string, ClientFilterDefinition<AssistantCareerRow>> = { facultad: { matches: (row, value) => row.faculty === value } }

const SORT_COLUMNS = {
  name: { label: "Carrera", value: nameOf },
  faculty: { label: "Facultad", value: (row: AssistantCareerRow) => row.faculty },
  teachers: { label: "Docentes", type: "number", value: (row: AssistantCareerRow) => row.teachers },
  questions: { label: "Preguntas", type: "number", value: (row: AssistantCareerRow) => row.questions },
  documents: { label: "Documentos", type: "number", value: (row: AssistantCareerRow) => row.documents },
  cost: { label: "Costo", type: "number", value: (row: AssistantCareerRow) => row.cost_usd },
  last: { label: "Último uso", type: "date", value: (row: AssistantCareerRow) => row.last_at },
} satisfies SortColumns<AssistantCareerRow>

export default function AssistantUsagePage() {
  const router = useRouter()
  const params = useSearchParams()
  const [period, setPeriod] = useState(() => params.get("period") ?? "")
  const query = useQuery({ ...assistantUsageQuery(period), placeholderData: keepPreviousData })
  const data = query.data ?? null
  const error = queryErrorMessage(query, "No se pudo cargar el uso del asistente")
  const careers = data?.careers ?? NO_CAREERS
  const faculties = useMemo(() => [...new Set(careers.flatMap(({ faculty }) => (faculty === null ? [] : [faculty])))].toSorted((left, right) => left.localeCompare(right, "es")).map((name) => ({ value: name, label: name })), [careers])
  const filter = useClientFilter(careers, searchable, FILTERS, true)
  const sort = useTableSort(filter.items, SORT_COLUMNS)
  const { items, meta, setPage } = useClientPagination(sort.items, 20, `${filter.criteria}|${sort.criteria}|${period}`, true)
  const decimals = costDecimalsOf(careers)

  const choosePeriod = (value: string): void => {
    const next = value === ALL ? "" : value
    setPeriod(next)
    mergeUrlParams({ period: next })
  }

  return (
    <PageFrame
      title="Uso por carrera"
      size="medium"
      loading={!data && !error}
      actions={
        data && (data.periods.length > 1 || period !== "") ? (
          <Field className="w-auto">
            <FieldLabel htmlFor="assistant-usage-period" className="sr-only">
              Periodo
            </FieldLabel>
            <Select value={period || ALL} onValueChange={choosePeriod}>
              <SelectTrigger id="assistant-usage-period" className="bg-card">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value={ALL}>Todos los periodos</SelectItem>
                  {data.periods.map(({ id, code }) => (
                    <SelectItem key={id} value={id}>
                      {code}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
        ) : null
      }
    >
      {error ? <LoadErrorState message={error} onRetry={() => void query.refetch()} /> : null}
      {!data && !error ? <LoadingSkeleton columns={7} filters centered={[3, 4, 5]} numbers={[6]} cardLines={2} cardFields={2} /> : null}
      {data && !error && careers.length === 0 && !query.isPlaceholderData ? <EmptyState title="No hay uso registrado" /> : null}
      {data && !error && careers.length > 0 ? (
        <div className="flex flex-col gap-4">
          <ClientFilterBar
            filter={filter}
            inputId="assistant-usage-search"
            label="Buscar carrera"
            placeholder="Buscar carrera"
            sort={sort}
            applied={appliedFilter(filter.values.facultad, faculties, () => filter.setValue("facultad", ALL), "Facultad")}
            filters={
              faculties.length > 1 ? (
                <Field>
                  <FieldLabel htmlFor="assistant-usage-faculty" className="sr-only">
                    Facultad
                  </FieldLabel>
                  <Select value={filter.values.facultad} onValueChange={(value) => filter.setValue("facultad", value)}>
                    <SelectTrigger id="assistant-usage-faculty">
                      <SelectValue placeholder="Todas las facultades" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value={ALL}>Todas las facultades</SelectItem>
                        {faculties.map(({ value, label }) => (
                          <SelectItem key={value} value={value}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
              ) : undefined
            }
          />
          <SortStatus sort={sort} />
          <RefreshingList busy={query.isPlaceholderData}>
            <Table label="Uso del asistente por carrera" className="sm:[&_td]:px-4! sm:[&_th_button]:px-4!">
              <TableHeader>
                <TableRow>
                  <SortableHead sort={sort} column="name">Carrera</SortableHead>
                  <SortableHead sort={sort} column="faculty">Facultad</SortableHead>
                  <SortableHead sort={sort} column="teachers" className="text-center">Docentes</SortableHead>
                  <SortableHead sort={sort} column="questions" className="text-center">Preguntas</SortableHead>
                  <SortableHead sort={sort} column="documents" className="text-center">Documentos</SortableHead>
                  <SortableHead sort={sort} column="cost" className="text-right">Costo</SortableHead>
                  <SortableHead sort={sort} column="last">Último uso</SortableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((row) => {
                  const href = paths.admin.assistantCareer(row.code ?? INSTITUTIONAL)
                  return (
                    <TableRow key={row.id ?? INSTITUTIONAL} className={clickableRowClass} onClick={(event) => activateRow(event.nativeEvent, () => router.push(href))}>
                      <TableCell>
                        <Link href={href} className={rowLinkClass}>
                          {nameOf(row)}
                        </Link>
                        {row.faculty === null ? null : <TableCardLine>{row.faculty}</TableCardLine>}
                        <TableCardLine>Último uso: {shortDate(row.last_at)}</TableCardLine>
                      </TableCell>
                      <TableCell className="sm:min-w-40!" data-card-hide="true">{row.faculty ?? <NoValue />}</TableCell>
                      <CountCell value={row.teachers} hidden />
                      <CountCell value={row.questions} />
                      <CountCell value={row.documents} hidden />
                      <MoneyCell usd={row.cost_usd} decimals={decimals} />
                      <TableCell data-card-hide="true">{shortDate(row.last_at)}</TableCell>
                    </TableRow>
                  )
                })}
                {items.length === 0 ? <TableEmpty colSpan={7}>Ninguna carrera coincide con la búsqueda</TableEmpty> : null}
              </TableBody>
            </Table>
          </RefreshingList>
          <TablePagination meta={meta} label="Paginación del uso por carrera" onPageChange={setPage} />
        </div>
      ) : null}
    </PageFrame>
  )
}
