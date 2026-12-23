"use client"

import { Building2, Eye, GraduationCap, Pencil } from "lucide-react"
import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { CatalogActions } from "@/components/domain/academic/CatalogActions"
import { appliedFilter } from "@/components/domain/AppliedFilters"
import { CATALOG_STATUS_OPTIONS, CatalogStatusFilter, statusMatches } from "@/components/domain/academic/CatalogStatusFilter"
import { ClientFilterBar } from "@/components/domain/ClientFilterBar"
import { LogoCardBody, logoCardClass } from "@/components/domain/academic/LogoCardBody"
import { IconTooltip } from "@/components/domain/IconTooltip"
import { StatusBadge } from "@/components/domain/StatusBadge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { facultyWindowToOpen, rememberCareerOrigin, saveFacultyWindow } from "@/lib/facultyWindow"
import { activateRow, clickableCardClass, clickableRowClass, highlightCardClass, rowLinkClass } from "@/lib/rowActivation"
import { paths } from "@/lib/routes"
import { useClientFilter, type ClientFilterDefinition } from "@/composables/useClientFilter"
import type { AcademicStructureProps, CatalogRecord } from "@/types/academic"

type FacultyCardsProps = Pick<AcademicStructureProps, "catalogs"> & {
  onChanged: (message: string) => void
}

const facultySearch = (faculty: CatalogRecord) => [faculty.nombre]
const facultyFilters: Record<string, ClientFilterDefinition<CatalogRecord>> = {
  estado: { matches: (faculty, value) => statusMatches(faculty.activo, value) },
}

const careerCount = (count: number): string => (count === 0 ? "Sin carreras" : count === 1 ? "1 carrera" : `${count} carreras`)

function FacultyCareersDialog({ faculty, careers, onClose }: { faculty: CatalogRecord; careers: AcademicStructureProps["catalogs"]["careers"]; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Carreras</DialogTitle>
          <DialogDescription>{faculty.nombre}</DialogDescription>
        </DialogHeader>
        {careers.length === 0 ? (
          <p className="text-muted-foreground">Esta facultad no tiene carreras</p>
        ) : (
          <ul className="flex flex-col divide-y rounded-md border" aria-label={`Carreras de ${faculty.nombre}`}>
            {careers.map((career) => (
              <li key={career.id}>
                <Link href={paths.admin.careerData(career.code)} onClick={() => rememberCareerOrigin(faculty.id)} className={`${clickableRowClass} focus-ring flex items-center gap-3 px-3 py-3 outline-hidden hover:bg-muted/50`}>
                  <GraduationCap className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span className={`${rowLinkClass} min-w-0 flex-1`}>{career.name}</span>
                  {career.active ? null : <StatusBadge label="Inactiva" tone="neutral" />}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cerrar
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Faculties as cards with their logo; each one shows its careers or opens its sheet. */
export function FacultyCards({ catalogs, onChanged }: FacultyCardsProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [viewingId, setViewingId] = useState(facultyWindowToOpen)
  useEffect(() => saveFacultyWindow(viewingId), [viewingId])
  const faculties = useMemo(() => [...catalogs.faculties].sort((left, right) => left.nombre.localeCompare(right.nombre, "es")), [catalogs.faculties])
  const filter = useClientFilter(faculties, facultySearch, facultyFilters, true)
  const counts = new Map<string, number>()
  for (const career of catalogs.careers) counts.set(career.faculty_id, (counts.get(career.faculty_id) ?? 0) + 1)
  const viewing = faculties.find((faculty) => faculty.id === viewingId) ?? null

  if (faculties.length === 0) {
    return <p className="py-10 text-center text-muted-foreground">No existen facultades registradas</p>
  }

  return (
    <div className="flex flex-col gap-4">
      <ClientFilterBar
        filter={filter}
        inputId="faculties-search"
        label="Buscar facultad"
        placeholder="Buscar por nombre de la facultad"
        applied={appliedFilter(filter.values.estado, CATALOG_STATUS_OPTIONS, () => filter.setValue("estado", "all"), "Estado")}
        filters={<CatalogStatusFilter id="faculties-status" value={filter.values.estado} onChange={(value) => filter.setValue("estado", value)} />}
      />
      {filter.items.length === 0 ? (
        <p className="py-10 text-center text-muted-foreground">Ninguna facultad coincide con la búsqueda</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Facultades">
          {filter.items.map((faculty) => (
            <li key={faculty.id} className="flex">
              <Card className={`${logoCardClass} ${clickableCardClass} ${highlightCardClass}`} onClick={(event) => activateRow(event.nativeEvent, () => setViewingId(faculty.id))}>
                <LogoCardBody
                  logoUrl={faculty.logo_url ?? null}
                  fallbackIcon={Building2}
                  title={faculty.nombre}
                  detailIcon={GraduationCap}
                  detail={careerCount(counts.get(faculty.id) ?? 0)}
                  inactive={!faculty.activo}
                  actions={
                    <>
                      <IconTooltip label="Ver carreras">
                        <Button type="button" variant="outline" size="icon-sm" aria-label={`Ver las carreras de ${faculty.nombre}`} onClick={() => setViewingId(faculty.id)}>
                          <Eye aria-hidden="true" />
                        </Button>
                      </IconTooltip>
                      <IconTooltip label="Editar">
                        <Button type="button" variant="outline" size="icon-sm" aria-label={`Editar la facultad ${faculty.nombre}`} onClick={() => setEditingId(faculty.id)}>
                          <Pencil aria-hidden="true" />
                        </Button>
                      </IconTooltip>
                    </>
                  }
                />
              </Card>
            </li>
          ))}
        </ul>
      )}
      {viewing ? (
        <FacultyCareersDialog
          faculty={viewing}
          careers={catalogs.careers.filter((career) => career.faculty_id === viewing.id).sort((left, right) => left.name.localeCompare(right.name, "es"))}
          onClose={() => setViewingId(null)}
        />
      ) : null}
      {faculties.map((faculty) => (
        <CatalogActions
          key={faculty.id}
          entity="facultad"
          recordId={faculty.id}
          recordName={faculty.nombre}
          active={faculty.activo}
          logoUrl={faculty.logo_url}
          deactivateBlockedReason={faculty.deactivate_block ?? null}
          lockReason={faculty.lock_reason ?? null}
          editOpen={editingId === faculty.id}
          startEditing
          onEditOpenChange={(open) => setEditingId((current) => (open ? faculty.id : current === faculty.id ? null : current))}
          onChanged={onChanged}
        />
      ))}
    </div>
  )
}
