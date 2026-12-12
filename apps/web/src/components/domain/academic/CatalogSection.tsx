"use client"

import { useMemo, useState } from "react"
import { CareerWorkLinks } from "@/components/domain/academic/CareerWorkLinks"
import { CatalogActions } from "@/components/domain/academic/CatalogActions"
import { ClientFilterBar } from "@/components/domain/ClientFilterBar"
import { StatusBadge } from "@/components/domain/StatusBadge"
import { TablePagination } from "@/components/domain/TablePagination"
import { SortableHead, SortStatus } from "@/components/domain/TableSort"
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useClientFilter } from "@/composables/useClientFilter"
import { useClientPagination } from "@/composables/useClientPagination"
import { useTableSort, type SortColumns } from "@/composables/useTableSort"
import { activateRow, clickableRowClass, rowButtonClass } from "@/lib/rowActivation"
import type { AcademicStructureProps } from "@/types/academic"

type Career = AcademicStructureProps["catalogs"]["careers"][number]

type CatalogSectionProps = Pick<AcademicStructureProps, "catalogs"> & {
  onChanged: (message: string) => void
}

type CatalogRow = { id: string; career: Career; facultyName: string }

const catalogRows = ({ faculties, careers }: AcademicStructureProps["catalogs"]): CatalogRow[] => {
  const byId = new Map(faculties.map((faculty) => [faculty.id, faculty]))

  return careers.map((career) => ({ id: career.id, career, facultyName: byId.get(career.faculty_id)?.nombre ?? "Facultad no disponible" }))
}

const rowSearch = (row: CatalogRow) => [row.facultyName, row.career.name]
const rowColumns = {
  faculty: { label: "Facultad", value: (row: CatalogRow) => row.facultyName },
  name: { label: "Carrera", value: (row: CatalogRow) => row.career.name },
  status: { label: "Estado", value: (row: CatalogRow) => (row.career.active ? "Activa" : "Inactiva") },
} satisfies SortColumns<CatalogRow>



export function CatalogSection({ catalogs, onChanged }: CatalogSectionProps) {
  const [editingId, setEditingId] = useState<string | null>(null)

  const rows = useMemo(() => catalogRows(catalogs), [catalogs])
  const filter = useClientFilter(rows, rowSearch)
  const sort = useTableSort(filter.items, rowColumns)
  const page = useClientPagination(sort.items, 20, `${filter.criteria}|${sort.criteria}`)
  // Dialogs stay outside the table so their clicks never reach a row.

  const editRecord = (id: string): void => setEditingId(id)
  const editOpenChange = (id: string) => (open: boolean) => setEditingId((current) => (open ? id : current === id ? null : current))

  return (
    <div className="flex flex-col gap-4">
      <ClientFilterBar
        filter={filter}
        inputId="careers-search"
        label="Buscar facultad o carrera"
        placeholder="Buscar por facultad o carrera"
        sort={sort}
      />
      <Table label="Carreras">
        <TableHeader>
          <TableRow>
            <SortableHead sort={sort} column="faculty">Facultad</SortableHead>
            <SortableHead sort={sort} column="name">Carrera</SortableHead>
            <SortableHead sort={sort} column="status">Estado</SortableHead>
            <TableHead className="w-12">
              <span className="sr-only">Trabajo de la carrera</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {page.items.length === 0 ? (
            <TableEmpty colSpan={4}>{filter.active ? "Ninguna carrera coincide con la búsqueda" : "No existen carreras registradas"}</TableEmpty>
          ) : (
            page.items.map(({ id, career, facultyName }) => (
              <TableRow
                key={id}
                className={clickableRowClass}
                data-row-arrow="none"
                onClick={(event) => activateRow(event.nativeEvent, () => editRecord(id))}
              >
                <TableCell>{facultyName}</TableCell>
                <TableCell>
                  <button type="button" className={rowButtonClass} onClick={() => editRecord(career.id)}>{career.name}</button>
                </TableCell>
                <TableCell>
                  <StatusBadge label={career.active ? "Activa" : "Inactiva"} tone={career.active ? "success" : "neutral"} />
                </TableCell>
                <TableCell className="relative" onClick={(event) => event.stopPropagation()}>{career.active ? <CareerWorkLinks careerCode={career.code} careerName={career.name} /> : null}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <SortStatus sort={sort} />
      <TablePagination meta={page.meta} label="Paginación de carreras" onPageChange={page.setPage} />
      {page.items.map(({ career }) => (
        <CatalogActions
          key={career.id}
          entity="carrera"
          recordId={career.id}
          recordName={career.name}
          recordCode={career.code}
          active={career.active}
          deactivateBlockedReason={career.deactivate_block ?? null}
          deactivateUsers={career.deactivate_users ?? null}
          lockReason={career.lock_reason ?? null}
          facultyId={career.faculty_id}
          faculties={catalogs.faculties}
          editOpen={editingId === career.id}
          onEditOpenChange={editOpenChange(career.id)}
          onChanged={onChanged}
        />
      ))}
    </div>
  )
}
