import type { ReactNode } from "react"
import { SyllabusStateBadge } from "@/components/domain/SyllabusStateBadge"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { availabilityLabel } from "@silabos/shared/lib/syllabusVisibleStatus"

type StatusLines = {
  /** El estado visible del sílabo; nulo cuando no toca mostrarlo (una revisión vieja, por ejemplo). */
  status: string | null
  /** Pausa, cierre o plazo vencido: va junto al estado porque limita lo que se puede hacer. */
  availability?: string | null
  /** Si a quien mira le toca actuar ahora. */
  pendingForMe?: boolean
  /** Avisos sueltos de la pantalla. */
  notes?: string[]
  sentAt?: string | null
}

/**
 * Las líneas bajo el título del sílabo: el chip del estado en la primera, con lo que limita el
 * proceso y «Pendiente de usted» al lado, y cuándo se envió debajo.
 * Es lo mismo para todos los roles; lo único que cambia es «Pendiente de usted».
 */
export const stateAndSentLines = ({ status, availability, pendingForMe, notes = [], sentAt }: StatusLines): ReactNode[] => {
  const extras = [availabilityLabel(availability ?? "") || null, pendingForMe === true ? "Pendiente de usted" : null, ...notes].filter(Boolean)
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
  return [state, sentAt ? `Enviado el ${formatDateDisplay(sentAt)}` : null].filter((line) => line !== null)
}
