"use client"

import { ChevronRight, GraduationCap } from "lucide-react"
import Link from "next/link"
import { useMemo, useState } from "react"
import { CatalogActions } from "@/components/domain/academic/CatalogActions"
import { CatalogStatusFilter, statusMatches } from "@/components/domain/academic/CatalogStatusFilter"
import { ClientFilterBar } from "@/components/domain/ClientFilterBar"
import { StatusBadge } from "@/components/domain/StatusBadge"
import { TablePagination } from "@/components/domain/TablePagination"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Field, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useClientFilter, type ClientFilterDefinition } from "@/composables/useClientFilter"
import { useClientPagination } from "@/composables/useClientPagination"
import { activateRow, cardTitleClass, clickableCardClass } from "@/lib/rowActivation"
import { paths } from "@/lib/routes"
import type { AcademicStructureProps, CatalogRecord } from "@/types/academic"

type Career = AcademicStructureProps["catalogs"]["careers"][number]

type CatalogSectionProps = Pick<AcademicStructureProps, "catalogs"> & {
  onChanged: (message: string) => void
}

type CareerCardItem = { id: string; career: Career; faculty: CatalogRecord | null }

const byName = (left: string, right: string): number => left.localeCompare(right, "es")
const facultyNameOf = (item: CareerCardItem): string => item.faculty?.nombre ?? "Facultad no disponible"

const careerItems = ({ faculties, careers }: AcademicStructureProps["catalogs"]): CareerCardItem[] => {
  const byId = new Map(faculties.map((faculty) => [faculty.id, faculty]))

  return careers
    .map((career) => ({ id: career.id, career, faculty: byId.get(career.faculty_id) ?? null }))
    .sort((left, right) => byName(facultyNameOf(left), facultyNameOf(right)) || byName(left.career.name, right.career.name))
}

const careerSearch = (item: CareerCardItem) => [facultyNameOf(item), item.career.name, item.career.code]
const careerFilters: Record<string, ClientFilterDefinition<CareerCardItem>> = {
  facultad: { matches: (item, value) => item.career.faculty_id === value },
  estado: { matches: (item, value) => statusMatches(item.career.active, value) },
}

function CareerCard({ item, onOpen }: { item: CareerCardItem; onOpen: () => void }) {
  const { career, faculty } = item

  return (
    <Card
      data-slot="career-card"
      className={`${clickableCardClass} flex-1 gap-0 overflow-hidden p-0 transition-interactive hover:bg-accent/40`}
      onClick={(event) => activateRow(event.nativeEvent, onOpen)}
    >
      <span className="flex h-32 items-center justify-center border-b bg-white p-4">
        {faculty?.logo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={faculty.logo_url} alt="" className="max-h-full max-w-full object-contain" />
        ) : (
          <GraduationCap className="size-10 text-muted-foreground" aria-hidden="true" />
        )}
      </span>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <button type="button" className={`${cardTitleClass} rounded-xs text-left font-medium outline-hidden focus-visible:underline focus-ring`} onClick={onOpen}>
          {career.name}
        </button>
        <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {career.code} · {facultyNameOf(item)}
          {!career.active ? <StatusBadge label="Inactiva" tone="neutral" /> : null}
        </span>
        {career.active ? (
          <div className="mt-auto pt-3">
            <Button asChild variant="outline" size="sm">
              <Link href={paths.admin.careerCurriculum(career.code)} aria-label={`Abrir carrera ${career.name}`}>
                Abrir carrera
                <ChevronRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        ) : null}
      </div>
    </Card>
  )
}

export function CatalogSection({ catalogs, onChanged }: CatalogSectionProps) {
  const [editingId, setEditingId] = useState<string | null>(null)

  const items = useMemo(() => careerItems(catalogs), [catalogs])
  const faculties = useMemo(() => [...catalogs.faculties].sort((left, right) => byName(left.nombre, right.nombre)), [catalogs.faculties])
  const filter = useClientFilter(items, careerSearch, careerFilters)
  const page = useClientPagination(filter.items, 20, filter.criteria)

  const editOpenChange = (id: string) => (open: boolean) => setEditingId((current) => (open ? id : current === id ? null : current))

  return (
    <div className="flex flex-col gap-4">
      <ClientFilterBar
        filter={filter}
        inputId="careers-search"
        label="Buscar facultad o carrera"
        placeholder="Buscar por facultad o carrera"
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
      {page.items.length === 0 ? (
        <p className="py-10 text-center text-muted-foreground">{filter.active ? "Ninguna carrera coincide con la búsqueda" : "No existen carreras registradas"}</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Carreras">
          {page.items.map((item) => (
            <li key={item.id} className="flex">
              <CareerCard item={item} onOpen={() => setEditingId(item.career.id)} />
            </li>
          ))}
        </ul>
      )}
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
