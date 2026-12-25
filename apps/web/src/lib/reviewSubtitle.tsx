import type { ReactNode } from "react"
import type { SyllabusEvent } from "@/api/reviews"
import { SyllabusHistoryBadge } from "@/components/domain/SyllabusHistoryBadge"
import { SyllabusStateBadge } from "@/components/domain/SyllabusStateBadge"

type StatusLines = {
  /** El estado visible del sílabo; nulo cuando no toca mostrarlo (una revisión vieja, por ejemplo). */
  status: string | null
  /** Los pasos del sílabo, de lo más reciente a lo más antiguo; sin ninguno no hay línea. */
  events?: SyllabusEvent[]
}

/**
 * Las líneas bajo el título del sílabo: el chip del estado en la primera, sin texto detrás, y
 * debajo el historial con la fecha de cada paso. Es lo mismo para todos los roles.
 */
export const stateAndHistoryLines = ({ status, events = [] }: StatusLines): ReactNode[] => {
  const state =
    status === null ? null : (
      <>
        <span>Estado:</span>
        <SyllabusStateBadge status={status} />
      </>
    )
  const history =
    events.length === 0 ? null : (
      <>
        <span>Historial:</span>
        <SyllabusHistoryBadge events={events} />
      </>
    )
  return [state, history].filter((line) => line !== null)
}
