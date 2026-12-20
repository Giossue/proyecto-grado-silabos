import { formatDateDisplay } from "@/lib/dateDisplay"

/** Líneas grises bajo el título del sílabo: «Estado: En revisión» y, debajo, «Enviado el 20 dic 2026, 4:11 p. m.». */
export const stateAndSentLines = (stateLabel: string | null, sentAt: string | null, notes: string[] = []): string[] => {
  const state = [stateLabel ? `Estado: ${stateLabel}` : null, ...notes].filter(Boolean).join(" · ")
  return [state, sentAt ? `Enviado el ${formatDateDisplay(sentAt)}` : ""].filter(Boolean)
}
