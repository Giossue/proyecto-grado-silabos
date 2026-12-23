import type { MouseEvent } from "react"
import type { Selection } from "@/composables/useSelection"
import { activateRow, clickableRowClass } from "@/lib/rowActivation"

export const selectableRow = (selection: Selection, id: string | null, open: (() => void) | null) => {
  const action = !selection.active ? open : id === null ? null : () => selection.toggle(id)

  return {
    className: action === null ? "" : selection.active ? "cursor-pointer" : clickableRowClass,
    onClick: (event: MouseEvent): void => {
      if (action !== null) activateRow(event.nativeEvent, action)
    },
  }
}
