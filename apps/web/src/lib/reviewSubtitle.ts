import { formatDateDisplay } from "@/lib/dateDisplay"
import { availabilityLabel, visibleStatusLabel } from "@silabos/shared/lib/syllabusVisibleStatus"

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
 * Las líneas grises bajo el título del sílabo: el estado en la primera y cuándo se envió debajo.
 * Es lo mismo para todos los roles; lo único que cambia es «Pendiente de usted».
 */
export const stateAndSentLines = ({ status, availability, pendingForMe, notes = [], sentAt }: StatusLines): string[] => {
  const first = [
    status === null ? null : `Estado: ${visibleStatusLabel(status)}`,
    availabilityLabel(availability ?? "") || null,
    pendingForMe === true ? "Pendiente de usted" : null,
    ...notes,
  ]
    .filter(Boolean)
    .join(" · ")
  return [first, sentAt ? `Enviado el ${formatDateDisplay(sentAt)}` : ""].filter(Boolean)
}
