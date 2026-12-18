"use client"

import { BookPlus } from "lucide-react"
import { Select, SelectContent, SelectGroup, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import type { Malla } from "@/types/academic"
import { MALLA_STATE_LABELS, studyModalityLabel } from "@silabos/shared/schemas/academic"

/** How a malla is shown to people: «Malla <código>», e.g. «Malla SW-8». */
export function mallaLabel(malla: Pick<Malla, "code">): string {
  return `Malla ${malla.code}`
}

export const openMallas = (mallas: Malla[]): Malla[] => mallas.filter((malla) => malla.state !== "cerrada")

export const shownMalla = (mallas: Malla[], chosenId: string | null): Malla | null => mallas.find((malla) => malla.id === chosenId) ?? mallas[0] ?? null

export const isOfMalla = (item: { malla_name?: string | null }, malla: Pick<Malla, "code">): boolean => item.malla_name === mallaLabel(malla)

/** Value of the «Nueva malla» entry: choosing it creates a malla instead of selecting one (malla ids are UUIDs). */
const NEW_MALLA = "nueva-malla"

/** Value of the optional «all mallas» entry, for screens that can also show every malla at once. */
export const ALL_MALLAS = "all"

type MallaToolbarProps = {
  mallas: Malla[]
  selected: Malla | null
  allLabel?: string
  disabled?: boolean
  className?: string
  onSelect: (mallaId: string) => void
  onCreate?: () => void
}

export function MallaToolbar({ mallas, selected, allLabel, disabled, className, onSelect, onCreate }: MallaToolbarProps) {
  return (
    <div className={cn("w-full max-w-96", className)} data-tour="malla-selector">
      <Select value={selected?.id ?? ALL_MALLAS} disabled={disabled} onValueChange={(value) => (value === NEW_MALLA ? onCreate?.() : onSelect(value))}>
        <SelectTrigger id="malla-selector" aria-label="Malla" className="w-full bg-card">
          <SelectValue placeholder="Elija una malla" />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {allLabel ? <SelectItem value={ALL_MALLAS}>{allLabel}</SelectItem> : null}
            {mallas.map((malla) => (
              <SelectItem key={malla.id} value={malla.id}>
                {mallaLabel(malla)} · {studyModalityLabel(malla.modality)} · {MALLA_STATE_LABELS[malla.state] ?? malla.state} · {malla.cycle_count === 1 ? "1 ciclo" : `${malla.cycle_count} ciclos`}
              </SelectItem>
            ))}
          </SelectGroup>
          {onCreate ? (
            <>
              <SelectSeparator />
              <SelectGroup>
                <SelectItem value={NEW_MALLA}>
                  <BookPlus aria-hidden="true" />
                  Nueva malla
                </SelectItem>
              </SelectGroup>
            </>
          ) : null}
        </SelectContent>
      </Select>
    </div>
  )
}
