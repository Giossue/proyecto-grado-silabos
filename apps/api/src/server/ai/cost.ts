import { ASSISTANT_MODELS } from "@silabos/shared/lib/assistantProviders"
import type { AiUsage } from "./gateway"

const PRICES = new Map(
  Object.values(ASSISTANT_MODELS)
    .flat()
    .map(({ id, price }) => [id, price] as const),
)
const PEAK_HOURS = [
  [1, 4],
  [6, 10],
] as const
const MILLION = 1_000_000

export const WEB_REQUEST_USD = 0.75 / 1000

export const NO_USAGE: AiUsage = { prompt: 0, completion: 0, cached: 0 }

export const addedUsage = (left: AiUsage, right: AiUsage): AiUsage => ({ prompt: left.prompt + right.prompt, completion: left.completion + right.completion, cached: left.cached + right.cached })

export const roundedCost = (usd: number): number => Math.round(usd * MILLION) / MILLION

function isPeak(at: number): boolean {
  const moment = new Date(at)
  const day = moment.getUTCDay()
  const hour = moment.getUTCHours()
  return day >= 1 && day <= 5 && PEAK_HOURS.some(([from, to]) => hour >= from && hour < to)
}

export function costOf(model: string, usage: AiUsage, at: number): number {
  const price = PRICES.get(model)
  if (price === undefined) return 0
  const total = (usage.prompt - usage.cached) * price.input + usage.cached * price.cached + usage.completion * price.output
  return (total * (isPeak(at) ? price.peak : 1)) / MILLION
}
