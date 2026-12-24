"use client"

import { useRouter } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { useEffect, useMemo, useRef, useState } from "react"
import { appliedFilter } from "@/components/domain/AppliedFilters"
import { ClientFilterBar } from "@/components/domain/ClientFilterBar"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { SortableHead, SortStatus } from "@/components/domain/TableSort"
import { StatusBadge, type StatusTone } from "@/components/domain/StatusBadge"
import { TableCardLine } from "@/components/domain/TableCardLine"
import { TablePagination } from "@/components/domain/TablePagination"
import { ConvocationOptionsDialog } from "@/components/domain/syllabus/ConvocationOptionsDialog"
import { ConvocationPeriodDialog } from "@/components/domain/syllabus/ConvocationPeriodDialog"
import { ConvocationRowActions, type ConvocationRowActionsHandle } from "@/components/domain/syllabus/ConvocationRowActions"
import type { ConvocationRow } from "@/components/domain/syllabus/convocationRows"
import { CurrentProcessCard, CurrentProcessCardSkeleton } from "@/components/domain/syllabus/CurrentProcessCard"
import { Field, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableEmpty, TableHeader, TableRow } from "@/components/ui/table"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useClientFilter, type ClientFilterDefinition } from "@/composables/useClientFilter"
import { useClientPagination } from "@/composables/useClientPagination"
import { useTableSort, type SortColumns } from "@/composables/useTableSort"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { paths } from "@/lib/routes"
import { activateRow, clickableRowClass, rowButtonClass } from "@/lib/rowActivation"
import { toast } from "@/lib/toast"
import { useDeadline } from "@/state/deadline"
import { setupChecklistState } from "@/state/setupChecklist"
import { queryErrorMessage } from "@/lib/queryClient"
import { dashboardSummaryQuery } from "@/queries/dashboard"
import { processOverviewQuery } from "@/queries/processes"

const STATE_LABELS = { en_curso: "En curso", pausado: "Pausado", cerrado: "Finalizado" } as const
const STATE_TONES = { en_curso: "success", pausado: "warning", cerrado: "info" } as const

const stateLabel = (row: ConvocationRow): string => (row.process ? STATE_LABELS[row.process.state] : "Sin iniciar")
const stateTone = (row: ConvocationRow): StatusTone => (row.process ? STATE_TONES[row.process.state] : "neutral")
const formatDate = (value: string): string => formatDateDisplay(value, { dateStyle: "medium" })

type RowWithProcess = ConvocationRow & { process: NonNullable<ConvocationRow["process"]> }

const hasProcess = (row: ConvocationRow): row is RowWithProcess => row.process !== null
const isInProgress = (row: ConvocationRow): row is RowWithProcess => row.process?.state === "en_curso" || row.process?.state === "pausado"

const searchable = (row: ConvocationRow): string[] => [row.code]

const FILTERS: Record<string, ClientFilterDefinition<ConvocationRow>> = {
  estado: { matches: (row, value) => (value === "sin_iniciar" ? row.process === null : row.process?.state === value) },
}

const SORT_COLUMNS = {
  period: { label: "Periodo", type: "date", value: (row: ConvocationRow) => row.starts_on },
  drafting: { label: "Elaboración de sílabos", type: "date", value: (row: ConvocationRow) => row.process?.starts_at },
  state: { label: "Estado", value: stateLabel },
} satisfies SortColumns<ConvocationRow>

const STATE_OPTIONS = [
  { value: "sin_iniciar", label: "Sin iniciar" },
  { value: "en_curso", label: "En curso" },
  { value: "pausado", label: "Pausados" },
  { value: "cerrado", label: "Finalizados" },
]

export default function AdminProcessesPage() {
  const router = useRouter()
  const query = useQuery(processOverviewQuery())
  const summaryQuery = useQuery(dashboardSummaryQuery())
  const governance = query.data?.governance ?? null
  const processData = query.data?.processes ?? null
  const summary = summaryQuery.data ?? null
  const { deadline, noProcess } = useDeadline()
  const loading = query.isFetching
  const error = queryErrorMessage(query, "No se pudieron cargar los periodos académicos")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const rowActions = useRef<ConvocationRowActionsHandle>(null)
  const loaded = governance !== null && processData !== null
  const setupReady = summary?.setup?.ready ?? true

  const rows = useMemo<ConvocationRow[]>(() => {
    const byPeriod = new Map((processData?.processes ?? []).map((process) => [process.period_id, process]))

    return (governance?.catalogs.periods ?? [])
      .toSorted((a, b) => b.starts_on.localeCompare(a.starts_on))
      .map((period) => ({ ...period, process: byPeriod.get(period.id) ?? null }))
  }, [governance, processData])
  const inProgress = useMemo(() => rows.find(isInProgress) ?? null, [rows])
  const featured = useMemo(() => inProgress ?? rows.find(hasProcess) ?? null, [inProgress, rows])
  const listed = useMemo(() => rows.filter((row) => row !== featured), [rows, featured])
  const onlyEarlier = featured !== null && listed.every((row) => row.starts_on < featured.starts_on)
  const filter = useClientFilter(listed, searchable, FILTERS, true)
  const sort = useTableSort(filter.items, SORT_COLUMNS)
  const { items: page, meta, setPage } = useClientPagination(sort.items, 20, `${filter.criteria}|${sort.criteria}`, true)
  const current = rows.find((row) => row.id === selectedId) ?? null

  useEffect(() => {
    if (query.data === null) router.replace(paths.dashboard)
  }, [query.data, router])

  useEffect(() => {
    if (summary?.setup !== undefined) setupChecklistState.update(summary.setup)
  }, [summary])

  const load = (): Promise<void> => Promise.all([query.refetch(), summaryQuery.refetch()]).then(() => undefined)

  const changed = async (notice: string): Promise<void> => {
    toast.success(notice)
    await load()
  }

  const select = (row: ConvocationRow): void => {
    setSelectedId(row.id)
    setSheetOpen(true)
  }

  const runAction = (key: string): void => {
    window.setTimeout(() => rowActions.current?.run(key), 0)
  }

  return (
    <PageFrame
      title="Periodos académicos"
      size="wide"
      loading={!loaded && !error}
      actionsSkeleton={loading && !loaded ? ["w-61"] : []}
      actions={
        loaded && setupReady && inProgress ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex" tabIndex={0}>
                <ConvocationPeriodDialog disabled onSaved={(message) => void changed(message)} />
              </span>
            </TooltipTrigger>
            <TooltipContent>Hay un proceso de sílabos en curso o pausado. Finalícelo o elimínelo antes de abrir otro</TooltipContent>
          </Tooltip>
        ) : loaded ? (
          // With setup steps left, the button opens «Antes de empezar» instead of the form.
          <ConvocationPeriodDialog
            open={creating}
            onOpenChange={(open) => (open && !setupReady ? setupChecklistState.requestOpen() : setCreating(open))}
            onSaved={(message) => void changed(message)}
          />
        ) : null
      }
    >
      {error ? (
        <LoadErrorState message={error} onRetry={() => void load()} />
      ) : loading && !loaded ? (
        <>
          {noProcess ? null : <CurrentProcessCardSkeleton finished={deadline?.state === "closed"} />}
          <LoadingSkeleton heading={noProcess ? undefined : "section"} rows={3} columns={3} filters badges={[3]} cardFields={1} />
        </>
      ) : null}
      {loaded && featured ? (
        <CurrentProcessCard
          key={featured.process.id}
          row={featured}
          status={<StatusBadge label={stateLabel(featured)} tone={stateTone(featured)} />}
          metrics={summary?.metrics ?? []}
          onChanged={(message) => void changed(message)}
        />
      ) : null}
      {loaded ? (
        <div className="flex flex-col gap-4">
          {featured ? <h2 className="text-lg font-semibold">{onlyEarlier ? "Periodos anteriores" : "Otros periodos"}</h2> : null}
          <ClientFilterBar
            filter={filter}
            inputId="processes-search"
            label="Buscar período"
            placeholder="Buscar por periodo"
            sort={sort}
            applied={appliedFilter(filter.values.estado, STATE_OPTIONS, () => filter.setValue("estado", "all"), "Estado")}
            filters={
              <Field>
                <FieldLabel htmlFor="processes-search-state" className="sr-only">
                  Estado
                </FieldLabel>
                <Select value={filter.values.estado} onValueChange={(value) => filter.setValue("estado", value)}>
                  <SelectTrigger id="processes-search-state">
                    <SelectValue placeholder="Todos los estados" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="all">Todos los estados</SelectItem>
                      {(featured ? STATE_OPTIONS.filter((option) => option.value !== "en_curso" && option.value !== "pausado") : STATE_OPTIONS).map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            }
          />

          <Table label="Periodos académicos">
            <TableHeader>
              <TableRow>
                <SortableHead sort={sort} column="period">Periodo</SortableHead>
                <SortableHead sort={sort} column="drafting">Elaboración de sílabos</SortableHead>
                <SortableHead sort={sort} column="state">Estado</SortableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.length === 0 ? (
                <TableEmpty colSpan={3}>{filter.active ? "Ningún período coincide con los filtros" : featured ? "Todavía no hay periodos anteriores" : "No hay periodos registrados. Cree el primero con «Nuevo periodo académico»"}</TableEmpty>
              ) : (
                page.map((row) => (
                  <TableRow
                    key={row.id}
                    className={clickableRowClass}
                    onClick={(event) => activateRow(event.nativeEvent, () => select(row))}
                  >
                    <TableCell>
                      <button type="button" className={rowButtonClass} aria-haspopup="dialog" aria-label={row.code} onClick={() => select(row)}>
                        <time dateTime={row.starts_on}>{formatDate(row.starts_on)}</time> → <time dateTime={row.ends_on}>{formatDate(row.ends_on)}</time>
                      </button>
                      <TableCardLine>
                        <StatusBadge label={stateLabel(row)} tone={stateTone(row)} />
                      </TableCardLine>
                    </TableCell>
                    {row.process ? (
                      <TableCell>
                        <time dateTime={row.process.starts_at}>{formatDate(row.process.starts_at)}</time> → <time dateTime={row.process.due_at}>{formatDate(row.process.due_at)}</time>
                      </TableCell>
                    ) : (
                      <TableCell className="text-muted-foreground">—</TableCell>
                    )}
                    <TableCell data-card-hide="true">
                      <StatusBadge label={stateLabel(row)} tone={stateTone(row)} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          <SortStatus sort={sort} />
          <TablePagination meta={meta} label="Paginación de periodos académicos" onPageChange={setPage} />
        </div>
      ) : null}
      {current ? (
        <>
          <ConvocationOptionsDialog open={sheetOpen} onOpenChange={setSheetOpen} row={current} onAction={runAction} />
          <ConvocationRowActions key={current.id} ref={rowActions} row={current} menu={false} onChanged={(message) => void changed(message)} />
        </>
      ) : null}
    </PageFrame>
  )
}
