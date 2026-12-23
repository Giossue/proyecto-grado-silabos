"use client"

import { Checkbox } from "@/components/ui/checkbox"
import { TableCell, TableHead } from "@/components/ui/table"
import type { Selection } from "@/composables/useSelection"

export function SelectionHead({ selection, ids, label }: { selection: Selection; ids: string[]; label: string }) {
  if (!selection.active) return null

  return (
    <TableHead className="w-10" data-selection-column="">
      {ids.length ? <Checkbox checked={selection.stateOf(ids)} aria-label={label} onCheckedChange={(checked) => selection.mark(ids, checked === true)} /> : null}
    </TableHead>
  )
}

export function SelectionCell({ selection, id, label }: { selection: Selection; id: string | null; label: string }) {
  if (!selection.active) return null

  return <TableCell>{id === null ? null : <Checkbox checked={selection.ids.has(id)} aria-label={label} onCheckedChange={() => selection.toggle(id)} />}</TableCell>
}
