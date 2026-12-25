import Link from "next/link"
import { SelectionCell, SelectionHead } from "@/components/domain/SelectionColumn"
import { SyllabusStateBadge } from "@/components/domain/SyllabusStateBadge"
import { TableCardLine } from "@/components/domain/TableCardLine"
import { SortableHead } from "@/components/domain/TableSort"
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { Selection } from "@/composables/useSelection"
import type { TableSort } from "@/composables/useTableSort"
import { rowLinkClass } from "@/lib/rowActivation"
import { selectableRow } from "@/lib/selectableRow"
import { cn } from "@/lib/utils"
import type { SyllabusVisibleStatus } from "@silabos/shared/lib/syllabusVisibleStatus"

export type HistoryEntry = {
  key: string
  href: string
  subject: string
  parallels: string[]
  career?: string
  teacher?: string | null
  status: SyllabusVisibleStatus
  /** El sílabo que se puede descargar; nulo si no está aprobado. */
  approvedId: string | null
}

type HistoryColumn = "subject" | "parallel" | "career" | "teacher" | "state"

type SyllabusHistoryTableProps<K extends HistoryColumn> = {
  label?: string
  /** Las columnas que se repetirían en todas las filas. */
  without?: HistoryColumn[]
  entries: HistoryEntry[]
  sort: TableSort<K>
  selection: Selection
  empty: string
  onOpen: (entry: HistoryEntry) => void
  onLink?: (entry: HistoryEntry) => void
}

const HEADS: { column: HistoryColumn; label: string; className?: string }[] = [
  { column: "subject", label: "Asignatura" },
  { column: "parallel", label: "Paralelo", className: "text-center" },
  { column: "career", label: "Carrera" },
  { column: "teacher", label: "Docente" },
  { column: "state", label: "Estado" },
]

/** La tabla de un período del historial, la misma para Docente, Coordinación y Biblioteca. */
export function SyllabusHistoryTable<K extends HistoryColumn>({ label = "Historial de sílabos", without = [], entries, sort, selection, empty, onOpen, onLink }: SyllabusHistoryTableProps<K>) {
  const heads = HEADS.filter(({ column }) => !without.includes(column))
  const sortable = (column: HistoryColumn): column is K => sort.options.some((option) => option.value.startsWith(`${column}:`))

  return (
    <Table label={label} className="sm:[&_td]:px-4! sm:[&_th_button]:px-4!">
      <TableHeader>
        <TableRow>
          <SelectionHead selection={selection} ids={entries.flatMap(({ approvedId }) => approvedId ?? [])} label="Seleccionar los sílabos aprobados de esta página" />
          {heads.map(({ column, label, className }) =>
            sortable(column) ? (
              <SortableHead key={column} sort={sort} column={column} className={className}>
                {label}
              </SortableHead>
            ) : (
              <TableHead key={column} scope="col" className={className}>
                {label}
              </TableHead>
            ),
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {entries.map((entry) => {
          const parallels = entry.parallels.join(", ")
          const people = [without.includes("career") ? null : entry.career, without.includes("teacher") ? null : entry.teacher].filter(Boolean).join(" · ")
          return (
            <TableRow key={entry.key} {...selectableRow(selection, entry.approvedId, () => onOpen(entry))}>
              <SelectionCell selection={selection} id={entry.approvedId} label={`Seleccionar ${entry.subject}, paralelo ${parallels}`} />
              <TableCell className="sm:min-w-40!">
                {selection.active ? (
                  entry.subject
                ) : (
                  <Link href={entry.href} className={rowLinkClass} onClick={() => onLink?.(entry)}>
                    {entry.subject}
                  </Link>
                )}
                <TableCardLine>
                  Paralelo {parallels}
                </TableCardLine>
                {people === "" ? null : <TableCardLine>{people}</TableCardLine>}
                <TableCardLine>
                  <SyllabusStateBadge status={entry.status} />
                </TableCardLine>
              </TableCell>
              <TableCell data-card-hide="true" className="text-center">
                {parallels}
              </TableCell>
              {without.includes("career") ? null : (
                <TableCell data-card-hide="true" className="sm:min-w-32!">
                  {entry.career}
                </TableCell>
              )}
              {without.includes("teacher") ? null : (
                <TableCell data-card-hide="true" className={cn("sm:min-w-40!", !entry.teacher && "text-muted-foreground")}>
                  {entry.teacher || "—"}
                </TableCell>
              )}
              <TableCell data-card-hide="true">
                <SyllabusStateBadge status={entry.status} />
              </TableCell>
            </TableRow>
          )
        })}
        {entries.length === 0 ? <TableEmpty colSpan={heads.length + (selection.active ? 1 : 0)}>{empty}</TableEmpty> : null}
      </TableBody>
    </Table>
  )
}
