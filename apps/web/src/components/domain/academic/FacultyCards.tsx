"use client"

import { Building2 } from "lucide-react"
import { useState } from "react"
import { CatalogActions } from "@/components/domain/academic/CatalogActions"
import { StatusBadge } from "@/components/domain/StatusBadge"
import { Card } from "@/components/ui/card"
import { cardTitleClass, clickableCardClass } from "@/lib/rowActivation"
import type { AcademicStructureProps } from "@/types/academic"

type FacultyCardsProps = Pick<AcademicStructureProps, "catalogs"> & {
  onChanged: (message: string) => void
}

const careerCount = (count: number): string => (count === 0 ? "Sin carreras" : count === 1 ? "1 carrera" : `${count} carreras`)

/** Faculties as cards with their logo; a card opens the faculty sheet. */
export function FacultyCards({ catalogs, onChanged }: FacultyCardsProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const faculties = [...catalogs.faculties].sort((left, right) => left.nombre.localeCompare(right.nombre, "es"))
  const counts = new Map<string, number>()
  for (const career of catalogs.careers) counts.set(career.faculty_id, (counts.get(career.faculty_id) ?? 0) + 1)

  if (faculties.length === 0) {
    return <p className="py-10 text-center text-muted-foreground">No existen facultades registradas</p>
  }

  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Facultades">
        {faculties.map((faculty) => (
          <li key={faculty.id} className="flex">
            <Card className="flex-1 gap-0 overflow-hidden p-0 transition-interactive hover:bg-accent/40">
              <button
                type="button"
                className={`${clickableCardClass} flex h-full w-full flex-col text-left outline-hidden focus-ring`}
                aria-label={`Abrir la facultad ${faculty.nombre}`}
                onClick={() => setEditingId(faculty.id)}
              >
                <span className="flex h-32 items-center justify-center border-b bg-white p-4">
                  {faculty.logo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={faculty.logo_url} alt="" className="max-h-full max-w-full object-contain" />
                  ) : (
                    <Building2 className="size-10 text-muted-foreground" aria-hidden="true" />
                  )}
                </span>
                <span className="flex flex-1 flex-col gap-1 p-4">
                  <span className={`${cardTitleClass} font-medium`}>{faculty.nombre}</span>
                  <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    {careerCount(counts.get(faculty.id) ?? 0)}
                    {!faculty.activo ? <StatusBadge label="Inactiva" tone="neutral" /> : null}
                  </span>
                </span>
              </button>
            </Card>
          </li>
        ))}
      </ul>
      {faculties.map((faculty) => (
        <CatalogActions
          key={faculty.id}
          entity="facultad"
          recordId={faculty.id}
          recordName={faculty.nombre}
          active={faculty.activo}
          logoUrl={faculty.logo_url}
          faculties={catalogs.faculties}
          deactivateBlockedReason={faculty.deactivate_block ?? null}
          lockReason={faculty.lock_reason ?? null}
          editOpen={editingId === faculty.id}
          onEditOpenChange={(open) => setEditingId((current) => (open ? faculty.id : current === faculty.id ? null : current))}
          onChanged={onChanged}
        />
      ))}
    </>
  )
}
