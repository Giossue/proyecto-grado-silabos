"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useMemo } from "react"
import { appliedFilter } from "@/components/domain/AppliedFilters"
import { EmptyState } from "@/components/domain/EmptyState"
import { CATALOG_STATUS_OPTIONS, CatalogStatusFilter, statusMatches } from "@/components/domain/academic/CatalogStatusFilter"
import { ClientFilterBar } from "@/components/domain/ClientFilterBar"
import { SortableHead, SortStatus } from "@/components/domain/TableSort"
import { StatusBadge } from "@/components/domain/StatusBadge"
import { TablePagination } from "@/components/domain/TablePagination"
import { Field, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableEmpty, TableHeader, TableRow } from "@/components/ui/table"
import { useClientFilter, type ClientFilterDefinition } from "@/composables/useClientFilter"
import { useClientPagination } from "@/composables/useClientPagination"
import { useTableSort, type SortColumns } from "@/composables/useTableSort"
import { forgetCareerOrigin } from "@/lib/facultyWindow"
import { activateRow, clickableRowClass, rowLinkClass } from "@/lib/rowActivation"
import { paths } from "@/lib/routes"
import type { AcademicStructureProps, CatalogRecord } from "@/types/academic"

type Career = AcademicStructureProps["catalogs"]["careers"][number]

type CatalogSectionProps = Pick<AcademicStructureProps, "catalogs">

type CareerCardItem = { id: string; career: Career; faculty: CatalogRecord | null }

const byName = (left: string, right: string): number => left.localeCompare(right, "es")
const facultyNameOf = (item: CareerCardItem): string => item.faculty?.nombre ?? "Facultad no disponible"

const careerItems = ({ faculties, careers }: AcademicStructureProps["catalogs"]): CareerCardItem[] => {
  const byId = new Map(faculties.map((faculty) => [faculty.id, faculty]))

  return careers
    .map((career) => ({ id: career.id, career, faculty: byId.get(career.faculty_id) ?? null }))
    .sort((left, right) => byName(facultyNameOf(left), facultyNameOf(right)) || byName(left.career.name, right.career.name))
}

const careerSearch = (item: CareerCardItem) => [facultyNameOf(item), item.career.name]
const careerFilters: Record<string, ClientFilterDefinition<CareerCardItem>> = {
  facultad: { matches: (item, value) => item.career.faculty_id === value },
  estado: { matches: (item, value) => statusMatches(item.career.active, value) },
}

const SORT_COLUMNS = {
  career: { label: "Carrera", value: (item: CareerCardItem) => item.career.name },
  faculty: { label: "Facultad", value: (item: CareerCardItem) => facultyNameOf(item) },
  status: { label: "Estado", value: (item: CareerCardItem) => (item.career.active ? "Activa" : "Inactiva") },
} satisfies SortColumns<CareerCardItem>

const careerHref = (career: Career): string => paths.admin.careerData(career.code)

export function CatalogSection({ catalogs }: CatalogSectionProps) {
  const items = useMemo(() => careerItems(catalogs), [catalogs])
  const faculties = useMemo(() => [...catalogs.faculties].sort((left, right) => byName(left.nombre, right.nombre)), [catalogs.faculties])
  const router = useRouter()
  const filter = useClientFilter(items, careerSearch, careerFilters, true)
  const sort = useTableSort(filter.items, SORT_COLUMNS)
  const page = useClientPagination(sort.items, 20, `${filter.criteria}|${sort.criteria}`, true)
  useEffect(() => forgetCareerOrigin(), [])

  if (items.length === 0) return <EmptyState title="No hay carreras registradas" description="Cree la primera con «Crear carrera»" />

  return (
    <div className="flex flex-col gap-4">
      <ClientFilterBar
        filter={filter}
        inputId="careers-search"
        label="Buscar facultad o carrera"
        placeholder="Buscar por facultad o carrera"
        sort={sort}
        applied={[
          ...appliedFilter(filter.values.facultad, faculties.map((faculty) => ({ value: faculty.id, label: faculty.nombre })), () => filter.setValue("facultad", "all"), "Facultad"),
          ...appliedFilter(filter.values.estado, CATALOG_STATUS_OPTIONS, () => filter.setValue("estado", "all"), "Estado"),
        ]}
        filters={
          <>
            <Field data-wide>
              <FieldLabel htmlFor="careers-faculty" className="sr-only">
                Facultad
              </FieldLabel>
              <Select value={filter.values.facultad} onValueChange={(value) => filter.setValue("facultad", value)}>
                <SelectTrigger id="careers-faculty">
                  <SelectValue placeholder="Todas las facultades" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="all">Todas las facultades</SelectItem>
                    {faculties.map((faculty) => (
                      <SelectItem key={faculty.id} value={faculty.id}>
                        {faculty.nombre}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            <CatalogStatusFilter id="careers-status" value={filter.values.estado} onChange={(value) => filter.setValue("estado", value)} />
          </>
        }
      />
      <Table label="Carreras">
        <TableHeader>
          <TableRow>
            <SortableHead sort={sort} column="career">Carrera</SortableHead>
            <SortableHead sort={sort} column="faculty">Facultad</SortableHead>
            <SortableHead sort={sort} column="status">Estado</SortableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {page.items.length === 0 ? (
            <TableEmpty colSpan={3}>Ninguna carrera coincide con la búsqueda</TableEmpty>
          ) : (
            page.items.map((item) => (
              <TableRow key={item.id} className={clickableRowClass} onClick={(event) => activateRow(event.nativeEvent, () => router.push(careerHref(item.career)))}>
                <TableCell>
                  <Link href={careerHref(item.career)} className={rowLinkClass} aria-label={`Abrir la carrera ${item.career.name}`}>
                    {item.career.name}
                  </Link>
                </TableCell>
                <TableCell>{facultyNameOf(item)}</TableCell>
                <TableCell data-card-no-label="true">
                  <StatusBadge label={item.career.active ? "Activa" : "Inactiva"} tone={item.career.active ? "success" : "neutral"} />
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <SortStatus sort={sort} />
      <TablePagination meta={page.meta} label="Paginación de carreras" onPageChange={page.setPage} />
    </div>
  )
}
