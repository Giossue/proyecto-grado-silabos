"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import { appliedFilter } from "@/components/domain/AppliedFilters"
import { type ConvocationDetail } from "@/api/convocations"
import { ClientFilterBar } from "@/components/domain/ClientFilterBar"
import { EmptyState } from "@/components/domain/EmptyState"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { MallaToolbar } from "@/components/domain/academic/curriculum/MallaToolbar"
import { SelectionCell, SelectionHead } from "@/components/domain/SelectionColumn"
import { SelectionToggle } from "@/components/domain/SelectionToggle"
import { NO_APPROVED, SyllabusArchiveBar } from "@/components/domain/syllabus/SyllabusArchiveBar"
import { SyllabusStateBadge } from "@/components/domain/SyllabusStateBadge"
import { TablePagination } from "@/components/domain/TablePagination"
import { SortableHead, SortStatus } from "@/components/domain/TableSort"
import { Field, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableEmpty, TableHeader, TableRow } from "@/components/ui/table"
import { useClientFilter, type ClientFilterDefinition } from "@/composables/useClientFilter"
import { useClientPagination } from "@/composables/useClientPagination"
import { useSelection } from "@/composables/useSelection"
import { useTableSort, type SortColumns } from "@/composables/useTableSort"
import { reviewAreaPaths } from "@/lib/routes"
import { TableCardLine } from "@/components/domain/TableCardLine"
import { rowLinkClass } from "@/lib/rowActivation"
import { selectableRow } from "@/lib/selectableRow"
import { cn } from "@/lib/utils"
import { SYLLABUS_VISIBLE_STATUS_OPTIONS, visibleStatusLabel } from "@silabos/shared/lib/syllabusVisibleStatus"
import { queryErrorMessage } from "@/lib/queryClient"
import { mallasQuery } from "@/queries/careerAcademics"
import { convocationQuery } from "@/queries/convocations"

type TrackedSyllabus = ConvocationDetail["convocation"]["syllabi"][number]

const HIDDEN_STATES = new Set(["borrador", "sin_iniciar"])
const openable = (item: TrackedSyllabus): string | null => (item.revision_id && !HIDDEN_STATES.has(item.state) ? item.revision_id : null)

const approvedId = (item: TrackedSyllabus): string | null => (item.state === "aprobado" ? item.id : null)

const searchable = (item: TrackedSyllabus): string[] => [item.subject]

const FILTERS: Record<string, ClientFilterDefinition<TrackedSyllabus>> = {
  estado: { matches: (item, value) => item.estado_visible === value },
  malla: { matches: (item, value) => item.malla_id === value },
}

const SORT_COLUMNS = {
  subject: { label: "Asignatura", value: (item: TrackedSyllabus) => item.subject },
  code: { label: "Código", value: (item: TrackedSyllabus) => item.code },
  parallels: { label: "Paralelo", value: (item: TrackedSyllabus) => item.parallels[0] },
  teacher: { label: "Docente", value: (item: TrackedSyllabus) => item.teachers[0] },
  state: { label: "Estado", value: (item: TrackedSyllabus) => visibleStatusLabel(item.estado_visible) },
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
  const sort = useTableSort(filter.items, SORT_COLUMNS)
  const { items: page, meta, setPage } = useClientPagination(sort.items, 20, `${filter.criteria}|${sort.criteria}`, true)

  const selection = useSelection()
  const approvedIds = filter.items.flatMap((item) => approvedId(item) ?? [])
  const approved = { total: approvedIds.length, ids: approvedIds }

  const retry = (): void => {
    void query.refetch()
  }
  const open = (revisionId: string): void => router.push(reviewAreaPaths().review(revisionId))

  if (error) return <LoadErrorState message={error} onRetry={retry} />
  if (loading && !data) return <LoadingSkeleton columns={5} malla filters centered={[3]} badges={[5]} cardLines={3} />
  if (!data && convocationId !== null) return null
  if (convocationId === null) return <EmptyState title="No hay un proceso de sílabos abierto" />
  if (source.length === 0) return <EmptyState title="No hay sílabos en el proceso" description="Se crean al asignar un docente a cada paralelo" />

  return (
    <div className="flex flex-col gap-4">
      {mallas.length > 0 ? <MallaToolbar className="max-sm:max-w-none" mallas={mallas} selected={chosenMalla} allLabel="Todas las mallas" onSelect={(id) => filter.setValue("malla", id)} /> : null}
      <ClientFilterBar
        filter={filter}
        inputId={`convocation-syllabi-search-${scope}`}
        label="Buscar expediente"
        placeholder="Buscar por asignatura"
        sort={sort}
        actions={approved.total > 0 || selection.active ? <SelectionToggle active={selection.active} onChange={selection.setActive} /> : null}
        applied={appliedFilter(filter.values.estado, SYLLABUS_VISIBLE_STATUS_OPTIONS, () => filter.setValue("estado", "all"), "Estado")}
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
                  {SYLLABUS_VISIBLE_STATUS_OPTIONS.map((option) => (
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

      <SyllabusArchiveBar selection={selection} approved={approved} />
      <Table label="Seguimiento del proceso de sílabos">
        <TableHeader>
          <TableRow>
            <SelectionHead selection={selection} ids={page.flatMap((item) => approvedId(item) ?? [])} label="Seleccionar los sílabos aprobados de esta página" />
            <SortableHead sort={sort} column="subject">Asignatura</SortableHead>
            <SortableHead sort={sort} column="code">Código</SortableHead>
            <SortableHead sort={sort} column="parallels" className="text-center">Paralelo</SortableHead>
            <SortableHead sort={sort} column="teacher">Docente</SortableHead>
            <SortableHead sort={sort} column="state">Estado</SortableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {page.length === 0 ? (
            <TableEmpty colSpan={selection.active ? 6 : 5}>Ningún sílabo coincide con la búsqueda</TableEmpty>
          ) : (
            page.map((syllabus) => {
              const opened = openable(syllabus)
              return (
              <TableRow key={syllabus.id} {...selectableRow(selection, approvedId(syllabus), opened ? () => open(opened) : null)}>
                <SelectionCell selection={selection} id={approvedId(syllabus)} label={`Seleccionar ${syllabus.subject}, paralelo ${syllabus.parallels.join(", ")}`} />
                <TableCell className="sm:min-w-40!">
                  <div>
                    {opened && !selection.active ? (
                      <Link href={reviewAreaPaths().review(opened)} className={rowLinkClass}>{syllabus.subject}</Link>
                    ) : (
                      syllabus.subject
                    )}
                  </div>
                  <TableCardLine>
                    {syllabus.code} · {syllabus.parallels.length === 1 ? "Paralelo" : "Paralelos"} {syllabus.parallels.join(", ")}
                  </TableCardLine>
                  <TableCardLine>{syllabus.teachers.join(", ")}</TableCardLine>
                </TableCell>
                <TableCell className="whitespace-nowrap" data-card-hide="true">{syllabus.code}</TableCell>
                <TableCell className="text-center" data-card-hide="true">{syllabus.parallels.join(", ")}</TableCell>
                <TableCell className={cn("sm:min-w-40!", syllabus.teachers.length === 0 && "text-muted-foreground")} data-card-hide="true">{syllabus.teachers.join(", ") || "—"}</TableCell>
                <TableCell data-card-no-label="true">
                  <SyllabusStateBadge status={syllabus.estado_visible} />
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
