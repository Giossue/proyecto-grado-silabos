"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import { appliedFilter } from "@/components/domain/AppliedFilters"
import { type ConvocationDetail } from "@/api/convocations"
import { reviewStageLabel } from "@/api/reviews"
import { ClientFilterBar } from "@/components/domain/ClientFilterBar"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { MallaToolbar } from "@/components/domain/academic/curriculum/MallaToolbar"
import { SyllabusStateBadge } from "@/components/domain/SyllabusStateBadge"
import { TablePagination } from "@/components/domain/TablePagination"
import { SortableHead, SortStatus } from "@/components/domain/TableSort"
import { Field, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableEmpty, TableHeader, TableRow } from "@/components/ui/table"
import { useClientFilter, type ClientFilterDefinition } from "@/composables/useClientFilter"
import { useClientPagination } from "@/composables/useClientPagination"
import { useTableSort, type SortColumns } from "@/composables/useTableSort"
import { reviewAreaPaths } from "@/lib/routes"
import { RowSecondary } from "@/components/domain/RowSecondary"
import { activateRow, clickableRowClass, rowLinkClass } from "@/lib/rowActivation"
import { SYLLABUS_STATE_OPTIONS, syllabusStateLabel } from "@silabos/shared/lib/syllabusStates"
import { queryErrorMessage } from "@/lib/queryClient"
import { mallasQuery } from "@/queries/careerAcademics"
import { convocationQuery } from "@/queries/convocations"

type TrackedSyllabus = ConvocationDetail["convocation"]["syllabi"][number]

const HIDDEN_STATES = new Set(["borrador", "sin_iniciar"])
const openable = (item: TrackedSyllabus): string | null => (item.revision_id && !HIDDEN_STATES.has(item.state) ? item.revision_id : null)

const searchable = (item: TrackedSyllabus): string[] => [item.subject, item.code, syllabusStateLabel(item.state)]

const FILTERS: Record<string, ClientFilterDefinition<TrackedSyllabus>> = {
  estado: { matches: (item, value) => item.state === value },
  malla: { matches: (item, value) => item.malla_id === value },
}

const SORT_COLUMNS = {
  subject: { label: "Asignatura", value: (item: TrackedSyllabus) => item.subject },
  parallels: { label: "Paralelos y docentes", value: (item: TrackedSyllabus) => item.parallels[0] },
  state: { label: "Estado", value: (item: TrackedSyllabus) => syllabusStateLabel(item.state) },
} satisfies SortColumns<TrackedSyllabus>

const NO_SYLLABI: TrackedSyllabus[] = []

export function ConvocationTrackingTable({ convocationId }: { convocationId: string | null }) {
  const router = useRouter()
  const query = useQuery({ ...convocationQuery(convocationId ?? ""), enabled: convocationId !== null })
  const data = convocationId !== null ? (query.data ?? null) : null
  const error = convocationId !== null ? queryErrorMessage(query, "No se pudo cargar el seguimiento del proceso de sílabos") : null
  const loading = convocationId !== null && data === null && error === null
  const scope = convocationId ?? "none"

  const source = useMemo(() => data?.convocation.syllabi ?? NO_SYLLABI, [data])
  const filter = useClientFilter(source, searchable, FILTERS, true)
  const mallas = useQuery(mallasQuery()).data ?? []
  const chosenMalla = mallas.find((malla) => malla.id === filter.values.malla) ?? null
  const sort = useTableSort(filter.items, SORT_COLUMNS, true)
  const { items: page, meta, setPage } = useClientPagination(sort.items, 20, `${filter.criteria}|${sort.criteria}`, true)

  const retry = (): void => {
    void query.refetch()
  }
  const open = (revisionId: string): void => router.push(reviewAreaPaths().review(revisionId))

  if (error) return <LoadErrorState message={error} onRetry={retry} />
  if (loading && !data) return <LoadingSkeleton variant="table" columns={3} filters={1} filterWidth="lg:w-44" actions={false} cellLines={[2, 2, 1]} badges={[3]} />
  if (!data && convocationId !== null) return null

  return (
    <div className="flex flex-col gap-4">
      {mallas.length > 0 ? <MallaToolbar className="max-sm:max-w-none" mallas={mallas} selected={chosenMalla} allLabel="Todas las mallas" onSelect={(id) => filter.setValue("malla", id)} /> : null}
      <ClientFilterBar
        filter={filter}
        inputId={`convocation-syllabi-search-${scope}`}
        label="Buscar expediente"
        placeholder="Buscar por asignatura o código"
        sort={sort}
        applied={appliedFilter(filter.values.estado, SYLLABUS_STATE_OPTIONS, () => filter.setValue("estado", "all"), "Estado")}
        filters={
          <Field>
            <FieldLabel htmlFor={`convocation-syllabi-search-state-${scope}`} className="sr-only">
              Estado
            </FieldLabel>
            <Select value={filter.values.estado} onValueChange={(value) => filter.setValue("estado", value)}>
              <SelectTrigger id={`convocation-syllabi-search-state-${scope}`}>
                <SelectValue placeholder="Todos los estados" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="all">Todos los estados</SelectItem>
                  {SYLLABUS_STATE_OPTIONS.map((option) => (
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

      <Table label="Seguimiento del proceso de sílabos">
        <TableHeader>
          <TableRow>
            <SortableHead sort={sort} column="subject">Asignatura</SortableHead>
            <SortableHead sort={sort} column="parallels">Paralelos y docentes</SortableHead>
            <SortableHead sort={sort} column="state">Estado</SortableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {page.length === 0 ? (
            <TableEmpty colSpan={3}>
              {filter.active ? "Ningún expediente coincide con los filtros" : convocationId === null ? "Aún no hay proceso de sílabos abierto en su carrera" : "Aún no hay sílabos: se crean al asignar docente a cada paralelo"}
            </TableEmpty>
          ) : (
            page.map((syllabus) => {
              const opened = openable(syllabus)
              return (
              <TableRow
                key={syllabus.id}
                className={opened ? clickableRowClass : ""}
                onClick={(event) => {
                  if (opened) activateRow(event.nativeEvent, () => open(opened))
                }}
              >
                <TableCell>
                  <div>
                    {opened ? (
                      <Link href={reviewAreaPaths().review(opened)} className={rowLinkClass}>{syllabus.subject}</Link>
                    ) : (
                      syllabus.subject
                    )}
                  </div>
                  <RowSecondary>{syllabus.code}</RowSecondary>
                </TableCell>
                <TableCell data-card-no-label="true">
                  <div>
                    {syllabus.parallels.length === 1 ? "Paralelo" : "Paralelos"} {syllabus.parallels.join(", ")}
                  </div>
                  <RowSecondary>{syllabus.teachers.join(", ")}</RowSecondary>
                </TableCell>
                <TableCell data-card-no-label="true">
                  <SyllabusStateBadge state={syllabus.state} />
                  {syllabus.state === "en_revision" && syllabus.stage ? (
                    <RowSecondary className="mt-1 [&>span]:text-xs">{reviewStageLabel(syllabus.stage)}</RowSecondary>
                  ) : syllabus.state === "correccion_solicitada" && syllabus.returned_by ? (
                    <RowSecondary className="mt-1 [&>span]:text-xs">Corrección pedida por {syllabus.returned_by === "biblioteca" ? "biblioteca" : "coordinación"}</RowSecondary>
                  ) : null}
                </TableCell>
              </TableRow>
              )
            })
          )}
        </TableBody>
      </Table>
      <SortStatus sort={sort} />
      <TablePagination meta={meta} label="Paginación del seguimiento del proceso de sílabos" onPageChange={setPage} />
    </div>
  )
}
