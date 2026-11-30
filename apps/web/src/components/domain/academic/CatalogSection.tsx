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
import { activateRow, rowButtonClass } from "@/lib/rowActivation"
import type { AcademicStructureProps, CatalogRecord } from "@/types/academic"

type Career = AcademicStructureProps["catalogs"]["careers"][number]

type CatalogSectionProps = Pick<AcademicStructureProps, "catalogs"> & {
  onChanged: (message: string) => void
}

// One row per career with its faculty; a faculty without careers keeps a row of its own so it stays reachable.
type CatalogRow = { id: string; career: Career | null; faculty: CatalogRecord | undefined; facultyName: string }

const catalogRows = ({ faculties, careers }: AcademicStructureProps["catalogs"]): CatalogRow[] => {
  const byId = new Map(faculties.map((faculty) => [faculty.id, faculty]))
  const used = new Set(careers.map((career) => career.faculty_id))

  return [
    ...careers.map((career) => {
      const faculty = byId.get(career.faculty_id)

      return { id: career.id, career, faculty, facultyName: faculty?.nombre ?? "Facultad no disponible" }
    }),
    ...faculties.filter((faculty) => !used.has(faculty.id)).map((faculty) => ({ id: faculty.id, career: null, faculty, facultyName: faculty.nombre })),
  ]
}

const rowSearch = (row: CatalogRow) => [row.career?.name ?? "", row.facultyName]
const rowColumns = {
  name: { label: "Carrera", value: (row: CatalogRow) => row.career?.name ?? null },
  faculty: { label: "Facultad", value: (row: CatalogRow) => row.facultyName },
} satisfies SortColumns<CatalogRow>

const NO_LIBRARIES: string[] = []

const inactiveBadge = (
  <span className="ml-2 inline-flex">
    <StatusBadge label="Inactiva" tone="neutral" />
  </span>
)

export function CatalogSection({ catalogs, onChanged }: CatalogSectionProps) {
  const [editingId, setEditingId] = useState<string | null>(null)

  const rows = useMemo(() => catalogRows(catalogs), [catalogs])
  const filter = useClientFilter(rows, rowSearch)
  const sort = useTableSort(filter.items, rowColumns)
  const page = useClientPagination(sort.items, 20, `${filter.criteria}|${sort.criteria}`)
  // Dialogs stay outside the table so their clicks never reach a row; a shared faculty mounts once.
  const pageFaculties = [...new Set(page.items.flatMap((row) => (row.faculty ? [row.faculty] : [])))]

  const editRecord = (id: string): void => setEditingId(id)
  const editOpenChange = (id: string) => (open: boolean) => setEditingId((current) => (open ? id : current === id ? null : current))

  return (
    <div className="flex flex-col gap-4">
      <ClientFilterBar
        filter={filter}
        inputId="careers-search"
        label="Buscar carrera o facultad"
        placeholder="Buscar por carrera o facultad"
        sort={sort}
      />
      <Table label="Listado académico">
        <TableHeader>
          <TableRow>
            <SortableHead sort={sort} column="name">Carrera</SortableHead>
            <SortableHead sort={sort} column="faculty">Facultad</SortableHead>
            <TableHead className="w-12">
              <span className="sr-only">Trabajo de la carrera</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {page.items.length === 0 ? (
            <TableEmpty colSpan={3}>{filter.active ? "Ninguna carrera ni facultad coincide con los filtros" : "No existen facultades ni carreras registradas"}</TableEmpty>
          ) : (
            page.items.map(({ id, career, faculty, facultyName }) => (
              <TableRow
                key={id}
                className="cursor-pointer"
                data-row-arrow="none"
                onClick={(event) => activateRow(event.nativeEvent, () => editRecord(id))}
              >
                <TableCell>
                  {career ? (
                    <>
                      <button type="button" className={rowButtonClass} onClick={() => editRecord(career.id)}>{career.name}</button>
                      {!career.active ? inactiveBadge : null}
                    </>
                  ) : (
                    <span className="text-muted-foreground">Sin carreras</span>
                  )}
                </TableCell>
                <TableCell
                  className={faculty ? "[&:hover>button]:underline" : undefined}
                  onClick={faculty ? (event) => {
                    event.stopPropagation()
                    activateRow(event.nativeEvent, () => editRecord(faculty.id))
                  } : undefined}
                >
                  {faculty ? (
                    <>
                      <button type="button" className={rowButtonClass} onClick={() => editRecord(faculty.id)}>{faculty.nombre}</button>
                      {!faculty.activo ? inactiveBadge : null}
                    </>
                  ) : (
                    facultyName
                  )}
                </TableCell>
                <TableCell className="relative" onClick={(event) => event.stopPropagation()}>{career?.active ? <CareerWorkLinks careerCode={career.code} careerName={career.name} /> : null}</TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <SortStatus sort={sort} />
      <TablePagination meta={page.meta} label="Paginación de facultades y carreras" onPageChange={page.setPage} />
      {page.items.map(({ career }) =>
        career ? (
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
        ) : null,
      )}
      {pageFaculties.map((faculty) => (
        <CatalogActions
          key={faculty.id}
          entity="facultad"
          recordId={faculty.id}
          recordName={faculty.nombre}
          active={faculty.activo}
          catalogLibraries={faculty.catalog_libraries ?? NO_LIBRARIES}
          logoUrl={faculty.logo_url}
          faculties={catalogs.faculties}
          deactivateBlockedReason={faculty.deactivate_block ?? null}
          lockReason={faculty.lock_reason ?? null}
          editOpen={editingId === faculty.id}
          onEditOpenChange={editOpenChange(faculty.id)}
          onChanged={onChanged}
        />
      ))}
    </div>
  )
}
