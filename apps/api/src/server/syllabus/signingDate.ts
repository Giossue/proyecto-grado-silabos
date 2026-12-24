import { calendarDate } from "./snapshotDocuments"

export type SigningPeriod = { startsOn: string; endsOn: string }

const display = (day: string): string => day.split("-").reverse().join("/")

/** Las fechas del periodo que ve el navegador para limitar el calendario de la ventana de firma. */
export function periodDatesOf(syllabus: { periodStartsOn?: string; periodEndsOn?: string }): { starts_on: string; ends_on: string } | null {
  return syllabus.periodStartsOn === undefined || syllabus.periodEndsOn === undefined ? null : { starts_on: syllabus.periodStartsOn, ends_on: syllabus.periodEndsOn }
}

/**
 * La fecha que se elige al firmar: un día del calendario (AAAA-MM-DD) dentro de las fechas del periodo del sílabo.
 * Devuelve el mensaje de error, o `null` si sirve. Sin las fechas del periodo no se acepta ninguna: no se puede comprobar el rango.
 */
export function signingDateError(value: unknown, label: string, period: SigningPeriod | null): string | null {
  const day = calendarDate(value)
  if (day === null) return `Elija la ${label} en el calendario.`
  if (period === null) return "No se pudieron comprobar las fechas del periodo. Intente de nuevo."
  if (day < period.startsOn || day > period.endsOn) {
    return `La ${label} debe estar dentro del periodo: del ${display(period.startsOn)} al ${display(period.endsOn)}.`
  }
  return null
}
