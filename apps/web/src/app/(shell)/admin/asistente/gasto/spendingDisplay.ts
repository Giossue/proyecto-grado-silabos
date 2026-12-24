import type { AssistantSpendingUse } from "@/api/assistantUsage"
import { DISPLAY_LOCALE } from "@/lib/dateDisplay"
import { counted } from "@/lib/numberDisplay"
import type { SpendingBar } from "./SpendingBars"

const SMALLEST_SHOWN = 0.0001
const SMALL = 0.1

type Decimals = 2 | 4

const amounts = {
  2: new Intl.NumberFormat(DISPLAY_LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" }),
  4: new Intl.NumberFormat(DISPLAY_LOCALE, { minimumFractionDigits: 4, maximumFractionDigits: 4, useGrouping: "always" }),
}
const small = new Intl.NumberFormat(DISPLAY_LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 4 })

const written = (usd: number, format: Intl.NumberFormat): string => {
  if (usd === 0) return `${amounts[2].format(0)} USD`
  return usd < SMALLEST_SHOWN ? `menos de ${amounts[4].format(SMALLEST_SHOWN)} USD` : `${format.format(usd)} USD`
}

/** Amounts that are read together share their decimals, so that none is rounded to zero and they line up. */
export const decimalsFor = (amountsShown: readonly (number | null)[]): Decimals => (amountsShown.some((usd) => usd !== null && usd > 0 && usd < SMALL) ? 4 : 2)

export const formatIn = (usd: number, decimals: Decimals): string => written(usd, amounts[decimals])

export const formatSpent = (usd: number): string => written(usd, usd < SMALL ? small : amounts[2])

const COLORS: Record<string, string> = { chat: "var(--chart-1)", documento: "var(--chart-2)", lectura: "var(--chart-3)", busqueda: "var(--chart-4)" }
const ORDER = Object.keys(COLORS)

export const colorOf = (use: string): string => COLORS[use] ?? "var(--chart-5)"

const placeOf = (use: string): number => (ORDER.includes(use) ? ORDER.indexOf(use) : ORDER.length)

export const inChartOrder = <T extends { use: string }>(uses: readonly T[]): T[] => uses.toSorted((left, right) => placeOf(left.use) - placeOf(right.use) || left.use.localeCompare(right.use, "es"))

export const barsOf = (uses: readonly AssistantSpendingUse[]): SpendingBar[] =>
  uses.map(({ use, name, times, average_usd, cost_usd }) => ({
    key: use,
    name,
    usd: cost_usd,
    color: colorOf(use),
    note: `${counted(times, "vez", "veces")}${average_usd === null ? "" : ` · ${formatSpent(average_usd)} cada una`}`,
  }))
