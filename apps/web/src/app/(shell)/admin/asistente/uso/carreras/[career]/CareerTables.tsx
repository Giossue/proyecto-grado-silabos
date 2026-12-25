"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useMemo, type ReactNode } from "react"
import type { AssistantReadDocument, AssistantThread } from "@/api/assistantUsage"
import { appliedFilter } from "@/components/domain/AppliedFilters"
import { ClientFilterBar } from "@/components/domain/ClientFilterBar"
import { EmptyState } from "@/components/domain/EmptyState"
import { TableCardLine } from "@/components/domain/TableCardLine"
import { TablePagination } from "@/components/domain/TablePagination"
import { SortableHead, SortStatus } from "@/components/domain/TableSort"
import { Field, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableEmpty, TableHeader, TableRow } from "@/components/ui/table"
import { useClientFilter, type ClientFilterDefinition, type UseClientFilterReturn } from "@/composables/useClientFilter"
import { useClientPagination } from "@/composables/useClientPagination"
import { useTableSort, type SortColumns, type TableSort } from "@/composables/useTableSort"
import { counted } from "@/lib/numberDisplay"
import { activateRow, clickableRowClass, rowLinkClass } from "@/lib/rowActivation"
import { paths } from "@/lib/routes"
import { costDecimalsOf, CountCell, MoneyCell, NoValue, shortDate } from "../../cells"
import { periodsOf, teachersOf, threadKey, type TeacherRow } from "../../usageRows"

const ALL = "all"

type ToolbarProps<T> = { id: string; label: string; filter: UseClientFilterReturn<T>; periods: string[]; sort: Pick<TableSort, "options" | "selected" | "choose"> }

function Toolbar<T>({ id, label, filter, periods, sort }: ToolbarProps<T>) {
  const options = periods.map((period) => ({ value: period, label: period }))
  const filters: ReactNode =
    periods.length > 1 ? (
      <Field>
        <FieldLabel htmlFor={`${id}-period`} className="sr-only">
          Periodo
        </FieldLabel>
        <Select value={filter.values.periodo} onValueChange={(value) => filter.setValue("periodo", value)}>
          <SelectTrigger id={`${id}-period`}>
            <SelectValue placeholder="Todos los periodos" />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value={ALL}>Todos los periodos</SelectItem>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </Field>
    ) : undefined
  return <ClientFilterBar filter={filter} inputId={id} label={label} placeholder={label} sort={sort} filters={filters} applied={appliedFilter(filter.values.periodo, options, () => filter.setValue("periodo", ALL), "Periodo")} />
}

const byPeriod = <T extends { period: string | null }>(): Record<string, ClientFilterDefinition<T>> => ({ periodo: { matches: (row, value) => row.period === value } })
const THREAD_FILTERS = byPeriod<AssistantThread>()
const DOCUMENT_FILTERS = byPeriod<AssistantReadDocument>()

const teacherOf = (thread: AssistantThread): string[] => [thread.teacher]
const subjectOf = (thread: AssistantThread): string[] => [thread.subject, thread.teacher]

const TEACHER_COLUMNS = {
  name: { label: "Docente", value: (row: TeacherRow) => row.name },
  subjects: { label: "Materias", type: "number", value: (row: TeacherRow) => row.subjects },
  questions: { label: "Preguntas", type: "number", value: (row: TeacherRow) => row.questions },
  cost: { label: "Costo", type: "number", value: (row: TeacherRow) => row.cost_usd },
  last: { label: "Último uso", type: "date", value: (row: TeacherRow) => row.last_at },
} satisfies SortColumns<TeacherRow>

export function TeachersTable({ code, threads }: { code: string; threads: AssistantThread[] }) {
  const router = useRouter()
  const filter = useClientFilter(threads, teacherOf, THREAD_FILTERS, true)
  const teachers = useMemo(() => teachersOf(filter.items), [filter.items])
  const sort = useTableSort(teachers, TEACHER_COLUMNS)
  const { items, meta, setPage } = useClientPagination(sort.items, 20, `${filter.criteria}|${sort.criteria}`, true)
  const decimals = costDecimalsOf(teachers)

  if (threads.length === 0) return <EmptyState title="No hay uso registrado" />

  return (
    <div className="flex flex-col gap-4">
      <Toolbar id="career-teachers" label="Buscar docente" filter={filter} periods={periodsOf(threads)} sort={sort} />
      <SortStatus sort={sort} />
      <Table label="Docentes que usaron el asistente">
        <TableHeader>
          <TableRow>
            <SortableHead sort={sort} column="name">Docente</SortableHead>
            <SortableHead sort={sort} column="subjects" className="text-center">Materias</SortableHead>
            <SortableHead sort={sort} column="questions" className="text-center">Preguntas</SortableHead>
            <SortableHead sort={sort} column="cost" className="text-right">Costo</SortableHead>
            <SortableHead sort={sort} column="last">Último uso</SortableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((row) => {
            const href = `${paths.admin.assistantTeacher(row.id)}?${new URLSearchParams({ carrera: code })}`
            return (
              <TableRow key={row.id} className={clickableRowClass} onClick={(event) => activateRow(event.nativeEvent, () => router.push(href))}>
                <TableCell>
                  <Link href={href} className={rowLinkClass}>
                    {row.name}
                  </Link>
                  <TableCardLine>
                    {counted(row.subjects, "materia", "materias")} · {shortDate(row.last_at)}
                  </TableCardLine>
                </TableCell>
                <CountCell value={row.subjects} hidden />
                <CountCell value={row.questions} />
                <MoneyCell usd={row.cost_usd} decimals={decimals} />
                <TableCell data-card-hide="true">{shortDate(row.last_at)}</TableCell>
              </TableRow>
            )
          })}
          {items.length === 0 ? <TableEmpty colSpan={5}>Ningún docente coincide con la búsqueda</TableEmpty> : null}
        </TableBody>
      </Table>
      <TablePagination meta={meta} label="Paginación de los docentes" onPageChange={setPage} />
    </div>
  )
}

const SUBJECT_COLUMNS = {
  subject: { label: "Materia", value: (row: AssistantThread) => `${row.subject} ${row.parallel}` },
  parallel: { label: "Paralelo", value: (row: AssistantThread) => row.parallel },
  period: { label: "Periodo", value: (row: AssistantThread) => row.period },
  teacher: { label: "Docente", value: (row: AssistantThread) => row.teacher },
  questions: { label: "Preguntas", type: "number", value: (row: AssistantThread) => row.questions },
  cost: { label: "Costo", type: "number", value: (row: AssistantThread) => row.cost_usd },
  last: { label: "Último uso", type: "date", value: (row: AssistantThread) => row.last_at },
} satisfies SortColumns<AssistantThread>

const withoutPeriod = Object.fromEntries(Object.entries(SUBJECT_COLUMNS).filter(([key]) => key !== "period")) as typeof SUBJECT_COLUMNS

export function SubjectsTable({ code, threads }: { code: string; threads: AssistantThread[] }) {
  const router = useRouter()
  const filter = useClientFilter(threads, subjectOf, THREAD_FILTERS, true)
  const periods = periodsOf(threads)
  const severalPeriods = periods.length > 1
  const sort = useTableSort(filter.items, severalPeriods ? SUBJECT_COLUMNS : withoutPeriod)
  const { items, meta, setPage } = useClientPagination(sort.items, 20, `${filter.criteria}|${sort.criteria}`, true)
  const decimals = costDecimalsOf(threads)

  if (threads.length === 0) return <EmptyState title="No hay uso registrado" />

  return (
    <div className="flex flex-col gap-4">
      <Toolbar id="career-subjects" label="Buscar materia o docente" filter={filter} periods={periods} sort={sort} />
      <SortStatus sort={sort} />
      <Table label="Materias en las que se usó el asistente">
        <TableHeader>
          <TableRow>
            <SortableHead sort={sort} column="subject">Materia</SortableHead>
            <SortableHead sort={sort} column="parallel" className="text-center">Paralelo</SortableHead>
            {severalPeriods ? <SortableHead sort={sort} column="period">Periodo</SortableHead> : null}
            <SortableHead sort={sort} column="teacher">Docente</SortableHead>
            <SortableHead sort={sort} column="questions" className="text-center">Preguntas</SortableHead>
            <SortableHead sort={sort} column="cost" className="text-right">Costo</SortableHead>
            <SortableHead sort={sort} column="last">Último uso</SortableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((row) => {
            const href = `${paths.admin.assistantTeacher(row.teacher_id)}?${new URLSearchParams({ carrera: code, materia: threadKey(row) })}`
            return (
              <TableRow key={`${row.teacher_id}:${threadKey(row)}`} className={clickableRowClass} onClick={(event) => activateRow(event.nativeEvent, () => router.push(href))}>
                <TableCell className="sm:min-w-40!">
                  <Link href={href} className={rowLinkClass}>
                    {row.subject}
                  </Link>
                  <TableCardLine>
                    Paralelo {row.parallel}
                    {severalPeriods ? ` · ${row.period}` : ""}
                  </TableCardLine>
                  <TableCardLine>{row.teacher}</TableCardLine>
                </TableCell>
                <TableCell className="text-center" data-card-hide="true">{row.parallel}</TableCell>
                {severalPeriods ? <TableCell data-card-hide="true">{row.period}</TableCell> : null}
                <TableCell className="sm:min-w-40!" data-card-hide="true">{row.teacher}</TableCell>
                <CountCell value={row.questions} />
                <MoneyCell usd={row.cost_usd} decimals={decimals} />
                <TableCell data-card-hide="true">{shortDate(row.last_at)}</TableCell>
              </TableRow>
            )
          })}
          {items.length === 0 ? <TableEmpty colSpan={severalPeriods ? 7 : 6}>Ninguna materia coincide con la búsqueda</TableEmpty> : null}
        </TableBody>
      </Table>
      <TablePagination meta={meta} label="Paginación de las materias" onPageChange={setPage} />
    </div>
  )
}

const REMOVED = "Documento eliminado"
const documentName = (row: AssistantReadDocument): string => row.name ?? REMOVED
const documentOf = (row: AssistantReadDocument): string[] => [documentName(row)]

const DOCUMENT_COLUMNS = {
  name: { label: "Documento", value: documentName },
  person: { label: "Subido por", value: (row: AssistantReadDocument) => row.person },
  read: { label: "Fecha", type: "date", value: (row: AssistantReadDocument) => row.read_at },
  cost: { label: "Costo", type: "number", value: (row: AssistantReadDocument) => row.cost_usd },
} satisfies SortColumns<AssistantReadDocument>

export function DocumentsTable({ documents }: { documents: AssistantReadDocument[] }) {
  const filter = useClientFilter(documents, documentOf, DOCUMENT_FILTERS, true)
  const sort = useTableSort(filter.items, DOCUMENT_COLUMNS)
  const { items, meta, setPage } = useClientPagination(sort.items, 20, `${filter.criteria}|${sort.criteria}`, true)
  const decimals = costDecimalsOf(documents)

  if (documents.length === 0) return <EmptyState title="No hay documentos procesados" />

  return (
    <div className="flex flex-col gap-4">
      <Toolbar id="career-documents" label="Buscar documento" filter={filter} periods={periodsOf(documents)} sort={sort} />
      <SortStatus sort={sort} />
      <Table label="Documentos procesados por la IA">
        <TableHeader>
          <TableRow>
            <SortableHead sort={sort} column="name">Documento</SortableHead>
            <SortableHead sort={sort} column="person">Subido por</SortableHead>
            <SortableHead sort={sort} column="read">Fecha</SortableHead>
            <SortableHead sort={sort} column="cost" className="text-right">Costo</SortableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((row) => (
            <TableRow key={row.id}>
              <TableCell>
                {row.name ?? <span className="text-muted-foreground">{REMOVED}</span>}
                <TableCardLine>{row.person ?? "Cuenta eliminada"}</TableCardLine>
              </TableCell>
              <TableCell data-card-hide="true">{row.person ?? <NoValue />}</TableCell>
              <TableCell>{shortDate(row.read_at)}</TableCell>
              <MoneyCell usd={row.cost_usd} decimals={decimals} />
            </TableRow>
          ))}
          {items.length === 0 ? <TableEmpty colSpan={4}>Ningún documento coincide con la búsqueda</TableEmpty> : null}
        </TableBody>
      </Table>
      <TablePagination meta={meta} label="Paginación de los documentos" onPageChange={setPage} />
    </div>
  )
}
