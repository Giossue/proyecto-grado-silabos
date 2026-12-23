import type { ReactNode } from "react"
import type { SyllabusEvent } from "@/api/reviews"
import { SyllabusHistoryBadge } from "@/components/domain/SyllabusHistoryBadge"
import { SyllabusStateBadge } from "@/components/domain/SyllabusStateBadge"
import { availabilityLabel } from "@silabos/shared/lib/syllabusVisibleStatus"

type StatusLines = {
  /** El estado visible del sílabo; nulo cuando no toca mostrarlo (una revisión vieja, por ejemplo). */
  status: string | null
  /** Pausa, cierre o plazo vencido: va junto al estado porque limita lo que se puede hacer. */
  availability?: string | null
  /** Avisos sueltos de la pantalla. */
  notes?: string[]
  /** Los pasos del sílabo, de lo más reciente a lo más antiguo; sin ninguno no hay línea. */
  events?: SyllabusEvent[]
}

/**
 * Las líneas bajo el título del sílabo: el chip del estado en la primera, con lo que limita el
 * proceso al lado, y debajo el historial con la fecha de cada paso. Es lo mismo para todos los roles.
 */
export const stateAndHistoryLines = ({ status, availability, notes = [], events = [] }: StatusLines): ReactNode[] => {
  const extras = [availabilityLabel(availability ?? "") || null, ...notes].filter(Boolean)
  const state =
    status === null && extras.length === 0 ? null : (
      <>
        {status === null ? null : (
          <>
            <span>Estado:</span>
            <SyllabusStateBadge status={status} />
          </>
        )}
        {extras.length === 0 ? null : <span>{`${status === null ? "" : "· "}${extras.join(" · ")}`}</span>}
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
