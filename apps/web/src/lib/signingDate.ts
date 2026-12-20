/** Las fechas del periodo del sílabo: la fecha que se elige al firmar tiene que caer entre las dos. */
export type PeriodDates = { starts_on: string; ends_on: string }

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** Hoy, si cae dentro del periodo; si no, vacía para que la elija. */
export const defaultSigningDate = (today: string, period: PeriodDates | null | undefined): string =>
  !period || (today >= period.starts_on && today <= period.ends_on) ? today : ""

export const isSigningDateValid = (value: string, period: PeriodDates | null | undefined): boolean =>
  DAY.test(value) && (!period || (value >= period.starts_on && value <= period.ends_on))
