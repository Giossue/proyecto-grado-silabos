import type { AssistantSpendingUse } from "@/api/assistantUsage"
import { DISPLAY_LOCALE } from "@/lib/dateDisplay"
import { counted, formatMoney } from "@/lib/numberDisplay"
import type { SpendingBar } from "./SpendingBars"

export type MoneyUnit = "dolares" | "centavos"

const SMALLEST_CENT = 0.01
const cents = new Intl.NumberFormat(DISPLAY_LOCALE, { maximumFractionDigits: 2 })
const wholeCents = new Intl.NumberFormat(DISPLAY_LOCALE, { maximumFractionDigits: 1 })

export const moneyUnitFor = (largest: number): MoneyUnit => (largest >= 1 ? "dolares" : "centavos")

export const inUnit = (usd: number, unit: MoneyUnit): number => (unit === "dolares" ? usd : usd * 100)

export function formatIn(usd: number, unit: MoneyUnit): string {
  if (unit === "dolares") return formatMoney(usd, "USD")
  const value = usd * 100
  if (value > 0 && value < SMALLEST_CENT) return `menos de ${cents.format(SMALLEST_CENT)} centavos`
  const shown = value >= 10 ? wholeCents.format(value) : cents.format(value)
  return `${shown} ${shown === "1" ? "centavo" : "centavos"}`
}

export const formatSpent = (usd: number): string => formatIn(usd, moneyUnitFor(usd))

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
